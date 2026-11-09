import { create } from 'zustand';
import { SerialPortInfo, SerialConnectionState, LineEnding } from '../types/device';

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
  { port: 'COM5', manufacturer: 'Silicon Labs', description: 'CP210x USB to UART Bridge' },
  { port: 'COM3', manufacturer: 'FTDI', description: 'FT232R USB UART' },
  { port: 'COM8', manufacturer: 'Espressif', description: 'ESP32-S3 JTAG/Serial Debug Unit' },
];

export const useDeviceStore = create<DeviceStore>((set, get) => ({
  availablePorts: DEFAULT_PORTS,
  connection: {
    isConnected: true,
    port: 'COM5',
    baudRate: 115200,
    lineEnding: 'both',
    autoScroll: true,
    timestamps: true,
    bytesReceived: 14280,
    bytesSent: 350,
  },

  scanPorts: async () => {
    // In browser or mock mode, keep ports fresh
    set({ availablePorts: DEFAULT_PORTS });
  },

  connect: async (port, baud) => {
    set((state) => ({
      connection: { ...state.connection, isConnected: true, port, baudRate: baud },
    }));
  },

  disconnect: async () => {
    set((state) => ({
      connection: { ...state.connection, isConnected: false },
    }));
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
