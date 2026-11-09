import { create } from 'zustand';
import { BottomPanelTab } from '../types/workbench';

export interface PlotDataPoint {
  time: number;
  values: number[];
}

interface PanelStore {
  activeTab: BottomPanelTab;
  outputLogs: string[];
  serialLogs: { timestamp: string; text: string; type: 'rx' | 'tx' | 'system' }[];
  plotData: PlotDataPoint[];
  plotChannels: string[];
  isPlotterRunning: boolean;
  setActiveTab: (tab: BottomPanelTab) => void;
  addOutputLog: (log: string) => void;
  clearOutput: () => void;
  addSerialLog: (text: string, type?: 'rx' | 'tx' | 'system') => void;
  clearSerialLogs: () => void;
  addPlotDataPoint: (point: PlotDataPoint) => void;
  clearPlotData: () => void;
  setIsPlotterRunning: (running: boolean) => void;
}

export const usePanelStore = create<PanelStore>((set) => ({
  activeTab: 'serial',
  outputLogs: [
    '[PlatformIO Core v6.1.16] Initialized system.',
    '[Toolchain] xtensa-esp32-elf-gcc v8.4.0 active.',
    '[Framework] Arduino-esp32 v2.0.14 loaded.',
  ],
  serialLogs: [
    { timestamp: '12:00:00.120', text: '[BOOT] ESP32 ROM Bootloader v2.1', type: 'system' },
    { timestamp: '12:00:00.340', text: '[BOOT] Flash chip mode: QIO, 40MHz, 4MB', type: 'system' },
    { timestamp: '12:00:00.600', text: '[SETUP] Initializing IOT_BOX_FIRMWARE subsystem...', type: 'rx' },
    { timestamp: '12:00:01.000', text: '[SYSTEM] Ready for telemetry and sensor acquisition.', type: 'rx' },
  ],
  plotData: [],
  plotChannels: ['Temperature (°C)', 'Humidity (%)', 'Pressure (hPa)'],
  isPlotterRunning: true,

  setActiveTab: (tab) => set({ activeTab: tab }),

  addOutputLog: (log) =>
    set((state) => ({ outputLogs: [...state.outputLogs, log] })),

  clearOutput: () => set({ outputLogs: [] }),

  addSerialLog: (text, type = 'rx') => {
    const timestamp = new Date().toTimeString().split(' ')[0] + '.' + String(Date.now() % 1000).padStart(3, '0');
    set((state) => ({
      serialLogs: [...state.serialLogs.slice(-500), { timestamp, text, type }],
    }));
  },

  clearSerialLogs: () => set({ serialLogs: [] }),

  addPlotDataPoint: (point) =>
    set((state) => ({
      plotData: [...state.plotData.slice(-200), point],
    })),

  clearPlotData: () => set({ plotData: [] }),

  setIsPlotterRunning: (running) => set({ isPlotterRunning: running }),
}));
