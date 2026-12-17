import { create } from 'zustand';
import { ThemeMode } from '../types/workbench';

interface SettingsStore {
  theme: ThemeMode;
  uiFontSize: number;
  uiZoomLevel: number;
  editorFontSize: number;
  editorLineHeight: number;
  minimap: boolean;
  lineNumbers: boolean;
  wordWrap: boolean;
  tabSize: number;
  autoSave: boolean;
  formatOnSave: boolean;
  defaultBaudRate: number;
  setTheme: (theme: ThemeMode) => void;
  setUiFontSize: (size: number) => void;
  setUiZoom: (zoom: number) => void;
  resetFontSizes: () => void;
  setEditorFontSize: (size: number) => void;
  setMinimap: (enabled: boolean) => void;
  setLineNumbers: (enabled: boolean) => void;
  setWordWrap: (enabled: boolean) => void;
  setAutoSave: (enabled: boolean) => void;
  setDefaultBaudRate: (baud: number) => void;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  theme: (
    localStorage.getItem('ide-theme-version') === '4'
      ? ((localStorage.getItem('ide-theme') || 'dark') as ThemeMode)
      : 'dark'
  ),
  uiFontSize: localStorage.getItem('ide-ui-font-size-version') === '2'
    ? Math.max(12, Math.min(22, Number(localStorage.getItem('ide-ui-font-size')) || 14))
    : 14,
  uiZoomLevel: localStorage.getItem('ide-zoom-version') === '2'
    ? Number(localStorage.getItem('ide-zoom-level')) || 1
    : 1,
  editorFontSize: 14,
  editorLineHeight: 22,
  minimap: true,
  lineNumbers: true,
  wordWrap: false,
  tabSize: 2,
  autoSave: true,
  formatOnSave: true,
  defaultBaudRate: Number(localStorage.getItem('ide-default-baud')) || 115200,

  setTheme: (theme) => {
    localStorage.setItem('ide-theme', theme);
    localStorage.setItem('ide-theme-version', '4');
    document.body.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
  },

  setUiFontSize: (uiFontSize) => {
    const clampedSize = Math.max(12, Math.min(22, uiFontSize));
    localStorage.setItem('ide-ui-font-size', String(clampedSize));
    localStorage.setItem('ide-ui-font-size-version', '2');
    document.documentElement.style.setProperty('--ui-font-size', `${clampedSize}px`);
    document.documentElement.style.setProperty('--ui-scale', String(clampedSize / 14));
    set({ uiFontSize: clampedSize });
  },
  setUiZoom: (zoom) => {
    const clamped = Math.max(0.7, Math.min(2.0, Math.round(zoom * 100) / 100));
    localStorage.setItem('ide-zoom-level', String(clamped));
    localStorage.setItem('ide-zoom-version', '2');
    (document.documentElement.style as any).zoom = String(clamped);
    set({ uiZoomLevel: clamped });
  },
  resetFontSizes: () => {
    localStorage.removeItem('ide-ui-font-size');
    localStorage.removeItem('ide-ui-font-size-version');
    localStorage.setItem('ide-zoom-level', '1');
    localStorage.setItem('ide-zoom-version', '2');
    (document.documentElement.style as any).zoom = '1';
    document.documentElement.style.setProperty('--ui-font-size', '14px');
    document.documentElement.style.setProperty('--ui-scale', '1');
    set({ uiFontSize: 14, editorFontSize: 14, uiZoomLevel: 1 });
  },
  setEditorFontSize: (editorFontSize) => set({ editorFontSize }),
  setMinimap: (minimap) => set({ minimap }),
  setLineNumbers: (lineNumbers) => set({ lineNumbers }),
  setWordWrap: (wordWrap) => set({ wordWrap }),
  setAutoSave: (autoSave) => set({ autoSave }),
  setDefaultBaudRate: (baud) => {
    const valid = Number(baud) || 115200;
    localStorage.setItem('ide-default-baud', String(valid));
    set({ defaultBaudRate: valid });
  },
}));
