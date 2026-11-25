import { create } from 'zustand';
import { ThemeMode } from '../types/workbench';

interface SettingsStore {
  theme: ThemeMode;
  uiFontSize: number;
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
  setEditorFontSize: (size: number) => void;
  setMinimap: (enabled: boolean) => void;
  setLineNumbers: (enabled: boolean) => void;
  setWordWrap: (enabled: boolean) => void;
  setAutoSave: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  theme: (
    localStorage.getItem('ide-theme-version') === '4'
      ? ((localStorage.getItem('ide-theme') || 'dark') as ThemeMode)
      : 'dark'
  ),
  uiFontSize: 13,
  editorFontSize: 14,
  editorLineHeight: 22,
  minimap: true,
  lineNumbers: true,
  wordWrap: false,
  tabSize: 2,
  autoSave: true,
  formatOnSave: true,
  defaultBaudRate: 115200,

  setTheme: (theme) => {
    localStorage.setItem('ide-theme', theme);
    localStorage.setItem('ide-theme-version', '4');
    document.body.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
  },

  setEditorFontSize: (editorFontSize) => set({ editorFontSize }),
  setMinimap: (minimap) => set({ minimap }),
  setLineNumbers: (lineNumbers) => set({ lineNumbers }),
  setWordWrap: (wordWrap) => set({ wordWrap }),
  setAutoSave: (autoSave) => set({ autoSave }),
}));
