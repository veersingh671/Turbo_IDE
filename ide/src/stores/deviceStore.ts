import { create } from 'zustand';
import { SerialPortInfo, SerialConnectionState, LineEnding } from '../types/device';
import { platformioService } from '../services/platformioService';

interface DeviceStore {
  availablePorts: SerialPortInfo[];
  connection: SerialConnectionState;
  scanPorts: () => Promise<void>;
  connect: (port: string, baud: number) => Promise<void>;
  disconnect: () => Promise<void>;
  setBaudRate: (baud: number) => void;
  setPort: (port: string) => void;
  setLineEnding: (ending: LineEnding) => void;
  toggleAutoScroll: () => void;
  toggleTimestamps: () => void;
}

const DEFAULT_PORTS: SerialPortInfo[] = [
  { port: 'COM3', manufacturer: 'wch.cn', description: 'USB-SERIAL CH340 (COM3)' },
];

export const useDeviceStore = create<DeviceStore>((set, get) => ({
  availablePorts: DEFAULT_PORTS,
  connection: {
    isConnected: false,
    port: 'COM3',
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
      if (Array.isArray(ports) && ports.length > 0) {
        set((state) => {
          const portNames = ports.map((p) => p.port);
          const currentValid = portNames.includes(state.connection.port);
          // Prefer active/selected port if valid, else prefer USB/CH340 (e.g. COM3) or non-Bluetooth
          const preferred = ports.find(
            (p) => p.port === 'COM3' || (p.description && !p.description.toLowerCase().includes('bluetooth'))
          );
          const nextPort = currentValid ? state.connection.port : (preferred?.port || ports[0].port);
          return {
            availablePorts: ports,
            connection: { ...state.connection, port: nextPort },
          };
        });
      }
    } catch (e) {
      console.warn('Failed to scan ports:', e);
    }
  },

  connect: async (port, baud) => {
    try {
      await platformioService.connectSerial(port, baud);
      set((state) => ({
        connection: { ...state.connection, isConnected: true, port, baudRate: baud },
      }));
    } catch (e) {
      console.error('Failed to connect serial port:', e);
    }
  },

  disconnect: async () => {
    try {
      await platformioService.disconnectSerial();
    } catch (e) {
      console.error('Failed to disconnect serial port:', e);
    } finally {
      set((state) => ({
        connection: { ...state.connection, isConnected: false },
      }));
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

  toggleAutoScroll: () =>
    set((state) => ({
      connection: { ...state.connection, autoScroll: !state.connection.autoScroll },
    })),

  toggleTimestamps: () =>
    set((state) => ({
      connection: { ...state.connection, timestamps: !state.connection.timestamps },
    })),
}));
