import { create } from 'zustand';
import { SerialPortInfo, SerialConnectionState, LineEnding } from '../types/device';
import { platformioService } from '../services/platformioService';

interface DeviceStore {
  availablePorts: SerialPortInfo[];
  isConnecting: boolean;
  pendingReconnect: { port: string; baudRate: number } | null;
  connection: SerialConnectionState;
  scanPorts: () => Promise<SerialPortInfo[]>;
  connect: (port: string, baud: number) => Promise<{ success: boolean; error?: string }>;
  disconnect: () => Promise<void>;
  markDisconnected: (port?: string) => void;
  clearPendingReconnect: () => void;
  resetBoard: () => Promise<{ success: boolean; error?: string }>;
  setBaudRate: (baud: number) => void;
  setPort: (port: string) => void;
  setLineEnding: (ending: LineEnding) => void;
  setAutoScroll: (enabled: boolean) => void;
  toggleAutoScroll: () => void;
  toggleTimestamps: () => void;
}

let manualDisconnectPending = false;

function arePortListsEqual(a: SerialPortInfo[], b: SerialPortInfo[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].port !== b[i].port ||
      (a[i].description || '') !== (b[i].description || '') ||
      (a[i].manufacturer || '') !== (b[i].manufacturer || '')
    ) {
      return false;
    }
  }
  return true;
}

export const useDeviceStore = create<DeviceStore>((set, get) => ({
  availablePorts: [],
  isConnecting: false,
  pendingReconnect: null,
  connection: {
    isConnected: false,
    port: '',
    baudRate: 115200,
    lineEnding: 'both',
    autoScroll: true,
    timestamps: true,
    bytesReceived: 0,
    bytesSent: 0,
  },

  scanPorts: async () => {
    try {
      const ports = await platformioService.listSerialPorts();
      const availablePorts = Array.isArray(ports) ? ports : [];
      const currentState = get();
      const isBluetooth = (p: SerialPortInfo) =>
        /bluetooth|bthmodem/i.test(`${p.description || ''} ${p.manufacturer || ''}`);
      const currentEntry = availablePorts.find((p) => p.port === currentState.connection.port);
      const preferred = availablePorts.find((p) => !isBluetooth(p));
      const keepCurrent = Boolean(
        currentState.connection.isConnected ||
          (currentEntry && (!isBluetooth(currentEntry) || !preferred))
      );
      const nextPort = keepCurrent
        ? currentState.connection.port
        : preferred?.port || '';

      if (
        arePortListsEqual(currentState.availablePorts, availablePorts) &&
        currentState.connection.port === nextPort
      ) {
        return currentState.availablePorts;
      }

      set((state) => ({
        availablePorts,
        connection:
          state.connection.port === nextPort
            ? state.connection
            : { ...state.connection, port: nextPort },
      }));
      return availablePorts;
    } catch (e) {
      console.warn('Failed to scan ports:', e);
      const currentState = get();
      if (
        currentState.availablePorts.length === 0 &&
        (currentState.connection.isConnected || currentState.connection.port === '')
      ) {
        return currentState.availablePorts;
      }
      set((state) => ({
        availablePorts: [],
        connection: state.connection.isConnected ? state.connection : { ...state.connection, port: '' },
      }));
      return [];
    }
  },

  connect: async (port, baud) => {
    if (!port) return { success: false, error: 'Select a serial port first' };
    set({ isConnecting: true });
    try {
      const result = await platformioService.connectSerial(port, baud);
      if (!result?.success) {
        set((state) => ({ connection: { ...state.connection, isConnected: false } }));
        return { success: false, error: result?.error || `Could not connect to ${port}` };
      }
      set((state) => ({
        pendingReconnect: null,
        connection: { ...state.connection, isConnected: true, port, baudRate: baud },
      }));
      return { success: true };
    } catch (e) {
      console.error('Failed to connect serial port:', e);
      set((state) => ({ connection: { ...state.connection, isConnected: false } }));
      return { success: false, error: e instanceof Error ? e.message : String(e) };
    } finally {
      set({ isConnecting: false });
    }
  },

  disconnect: async () => {
    manualDisconnectPending = true;
    try {
      await platformioService.disconnectSerial();
    } catch (e) {
      console.error('Failed to disconnect serial port:', e);
    } finally {
      manualDisconnectPending = false;
      set((state) => ({
        pendingReconnect: null,
        connection: { ...state.connection, isConnected: false },
      }));
    }
  },

  markDisconnected: (disconnectedPort) =>
    set((state) => {
      const targetPort = disconnectedPort || state.connection.port;
      const shouldAutoReconnect =
        !manualDisconnectPending && state.connection.isConnected && Boolean(targetPort);
      return {
        pendingReconnect: shouldAutoReconnect
          ? { port: targetPort, baudRate: state.connection.baudRate }
          : state.pendingReconnect,
        connection: { ...state.connection, isConnected: false },
      };
    }),

  clearPendingReconnect: () => set({ pendingReconnect: null }),

  resetBoard: async () => {
    const port = get().connection.port;
    try {
      return await platformioService.resetBoard(port);
    } catch (e: any) {
      return { success: false, error: e.message || String(e) };
    }
  },

  setBaudRate: (baud) =>
    set((state) => ({
      connection: { ...state.connection, baudRate: baud },
    })),

  setPort: (port) =>
    set((state) => ({
      connection: { ...state.connection, port },
    })),

  setLineEnding: (ending) =>
    set((state) => ({
      connection: { ...state.connection, lineEnding: ending },
    })),

  setAutoScroll: (autoScroll) =>
    set((state) => ({
      connection: { ...state.connection, autoScroll },
    })),

  toggleAutoScroll: () =>
    set((state) => ({
      connection: { ...state.connection, autoScroll: !state.connection.autoScroll },
    })),

  toggleTimestamps: () =>
    set((state) => ({
      connection: { ...state.connection, timestamps: !state.connection.timestamps },
    })),
}));
