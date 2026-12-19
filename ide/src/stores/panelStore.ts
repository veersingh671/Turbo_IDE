import { create } from 'zustand';
import { BottomPanelTab } from '../types/workbench';
import { useSettingsStore } from './settingsStore';

export interface PlotDataPoint {
  time: number;
  values: number[];
}

export interface SerialLogEntry {
  timestamp: string;
  epochMs: number;
  text: string;
  type: 'rx' | 'tx' | 'system';
}

interface PanelStore {
  activeTab: BottomPanelTab;
  outputLogs: string[];
  serialLogs: SerialLogEntry[];
  plotData: PlotDataPoint[];
  plotChannels: string[];
  isPlotterRunning: boolean;
  isSerialPaused: boolean;
  setActiveTab: (tab: BottomPanelTab) => void;
  addOutputLog: (log: string) => void;
  clearOutput: () => void;
  addSerialLog: (text: string, type?: 'rx' | 'tx' | 'system') => void;
  addSerialBatch: (lines: string[]) => void;
  clearSerialLogs: () => void;
  addPlotDataPoint: (point: PlotDataPoint) => void;
  clearPlotData: () => void;
  setIsPlotterRunning: (running: boolean) => void;
  setSerialPaused: (paused: boolean) => void;
  ingestSerialChunk: (chunk: string) => void;
  flushSerialBuffer: () => void;
  resetSerialStreamBuffers: () => void;
}

let serialRxBuffer = '';
let pausedSerialLines: string[] = [];

const emitSerialLines = (
  lines: string[],
  addSerialLog: (text: string, type?: 'rx' | 'tx' | 'system') => void,
  addPlotDataPoint: (point: PlotDataPoint) => void,
  isPlotterRunning: boolean
) => {
  for (const line of lines) {
    if (!line && lines.length > 1) continue;
    addSerialLog(line, 'rx');
    if (isPlotterRunning) {
      const numbers = line
        .trim()
        .split(/[,;\t ]+/)
        .map((value) => parseFloat(value))
        .filter((value) => !isNaN(value));
      if (numbers.length > 0) {
        addPlotDataPoint({ time: Date.now(), values: numbers });
      }
    }
  }
};

export const usePanelStore = create<PanelStore>((set, get) => ({
  activeTab: 'terminal',
  outputLogs: [
    '[PlatformIO Core] Ready.',
  ],
  serialLogs: [],
  plotData: [],
  plotChannels: ['Channel 1', 'Channel 2', 'Channel 3'],
  isPlotterRunning: true,
  isSerialPaused: false,

  setActiveTab: (tab) => set({ activeTab: tab }),

  addOutputLog: (log) =>
    set((state) => ({ outputLogs: [...state.outputLogs, log] })),

  clearOutput: () => set({ outputLogs: [] }),

  addSerialLog: (text, type = 'rx') => {
    const now = Date.now();
    const timestamp = new Date(now).toTimeString().split(' ')[0] + '.' + String(now % 1000).padStart(3, '0');
    const maxLogs = useSettingsStore.getState().serialBufferSize || 500;
    set((state) => ({
      serialLogs: [...state.serialLogs, { timestamp, epochMs: now, text, type }].slice(-maxLogs),
    }));
  },

  addSerialBatch: (lines) => {
    if (!lines.length) return;
    const now = Date.now();
    const baseTime = new Date(now).toTimeString().split(' ')[0];
    const timestamp = `${baseTime}.${String(now % 1000).padStart(3, '0')}`;
    const newLogs: SerialLogEntry[] = [];
    const newPoints: PlotDataPoint[] = [];
    const plotterRunning = get().isPlotterRunning;
    const { serialBufferSize, plotterMaxSamples } = useSettingsStore.getState();

    for (const line of lines) {
      if (!line && lines.length > 1) continue;
      newLogs.push({ timestamp, epochMs: now, text: line, type: 'rx' });
      if (plotterRunning) {
        const numbers = line
          .trim()
          .split(/[,;\t ]+/)
          .map((value) => parseFloat(value))
          .filter((value) => !isNaN(value));
        if (numbers.length > 0) {
          newPoints.push({ time: now, values: numbers });
        }
      }
    }

    if (newLogs.length === 0 && newPoints.length === 0) return;
    const maxLogs = serialBufferSize || 500;
    const maxSamples = plotterMaxSamples || 200;
    set((state) => ({
      ...(newLogs.length > 0 ? { serialLogs: [...state.serialLogs, ...newLogs].slice(-maxLogs) } : {}),
      ...(newPoints.length > 0 ? { plotData: [...state.plotData, ...newPoints].slice(-maxSamples) } : {}),
    }));
  },

  clearSerialLogs: () => {
    serialRxBuffer = '';
    pausedSerialLines = [];
    set({ serialLogs: [] });
  },

  addPlotDataPoint: (point) => {
    const maxSamples = useSettingsStore.getState().plotterMaxSamples || 200;
    set((state) => ({
      plotData: [...state.plotData, point].slice(-maxSamples),
    }));
  },

  clearPlotData: () => set({ plotData: [] }),

  setIsPlotterRunning: (running) => set({ isPlotterRunning: running }),

  setSerialPaused: (paused) => {
    set({ isSerialPaused: paused });
    if (!paused && pausedSerialLines.length > 0) {
      const pending = pausedSerialLines;
      pausedSerialLines = [];
      get().addSerialBatch(pending);
    }
  },

  ingestSerialChunk: (chunk) => {
    serialRxBuffer += chunk;
    const lines = serialRxBuffer.split(/\r\n|\n|\r/);
    serialRxBuffer = lines.pop() || '';
    if (lines.length === 0) return;

    const { isSerialPaused, addSerialBatch } = get();
    if (isSerialPaused) {
      pausedSerialLines = [...pausedSerialLines, ...lines].slice(-2000);
    } else {
      addSerialBatch(lines);
    }
  },

  flushSerialBuffer: () => {
    if (!serialRxBuffer) return;
    const remaining = serialRxBuffer;
    serialRxBuffer = '';
    const { isSerialPaused, addSerialBatch } = get();
    if (isSerialPaused) {
      pausedSerialLines = [...pausedSerialLines, remaining].slice(-2000);
    } else {
      addSerialBatch([remaining]);
    }
  },

  resetSerialStreamBuffers: () => {
    serialRxBuffer = '';
    pausedSerialLines = [];
  },
}));
