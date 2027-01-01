import { create } from 'zustand';
import { EditorFile, CursorPosition, ProblemItem } from '../types/editor';
import { getFileLanguage } from '../utils/fileLanguage';
import { useSettingsStore } from './settingsStore';
import { doesProblemMatchFile } from '../utils/buildFailureExplainer';

const autoSaveTimers = new Map<string, number>();

function clearAutoSaveTimer(path: string) {
  const timer = autoSaveTimers.get(path);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    autoSaveTimers.delete(path);
  }
}

function prepareContentForSave(content: string, isAutoSave = false): string {
  const { trimTrailingWhitespace, insertFinalNewline } = useSettingsStore.getState();
  let next = content;

  if (!isAutoSave && trimTrailingWhitespace) {
    next = next.replace(/[ \t]+(?=\r?\n|$)/g, '');
  }

  if (!isAutoSave && insertFinalNewline && next.length > 0 && !next.endsWith('\n')) {
    next += next.includes('\r\n') ? '\r\n' : '\n';
  }

  return next;
}

interface EditorStore {
  openFiles: EditorFile[];
  activeFilePath: string | null;
  cursorPosition: CursorPosition;
  problems: ProblemItem[];
  openFile: (file: Omit<EditorFile, 'isDirty'> & { isDirty?: boolean }) => void;
  openFileFromDisk: (filePath: string, options?: { forceReload?: boolean; workspacePath?: string }) => Promise<void>;
  reloadOpenFilesFromDisk: () => Promise<void>;
  hydrateWorkspaceFiles: () => Promise<void>;
  closeFile: (path: string) => void;
  closeOtherFiles: (path: string) => void;
  closeAllFiles: () => void;
  updateFileContent: (path: string, content: string) => void;
  saveFile: (path: string, options?: { isAutoSave?: boolean }) => Promise<boolean>;
  saveAll: () => Promise<boolean>;
  clearAllAutoSaveTimers: () => void;
  createNewFileTab: (fileName?: string) => Promise<void>;
  setActiveFile: (path: string) => void;
  setCursorPosition: (pos: CursorPosition) => void;
  setProblems: (problems: ProblemItem[]) => void;
  clearProblems: () => void;
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  openFiles: [],
  activeFilePath: null,
  cursorPosition: { lineNumber: 1, column: 1 },
  problems: [],

  openFile: (file) =>
    set((state) => {
      const existing = state.openFiles.find((f) => f.path === file.path);
      if (existing) {
        if (existing.isPlaceholder || !file.isPlaceholder) {
          return {
            openFiles: state.openFiles.map((f) =>
              f.path === file.path ? { ...file, isDirty: file.isDirty ?? false, isPlaceholder: false } : f
            ),
            activeFilePath: file.path,
          };
        }
        return { activeFilePath: file.path };
      }
      return {
        openFiles: [...state.openFiles, { ...file, isDirty: file.isDirty ?? false }],
        activeFilePath: file.path,
      };
    }),

  closeFile: (path) => {
    clearAutoSaveTimer(path);
    set((state) => {
      const newFiles = state.openFiles.filter((f) => f.path !== path);
      let newActive = state.activeFilePath;
      if (state.activeFilePath === path) {
        newActive = newFiles.length > 0 ? newFiles[newFiles.length - 1].path : null;
      }
      return { openFiles: newFiles, activeFilePath: newActive };
    });
  },

  closeOtherFiles: (path) => {
    for (const key of autoSaveTimers.keys()) {
      if (key !== path) clearAutoSaveTimer(key);
    }
    set((state) => ({
      openFiles: state.openFiles.filter((f) => f.path === path),
      activeFilePath: path,
    }));
  },

  closeAllFiles: () => {
    for (const timer of autoSaveTimers.values()) {
      window.clearTimeout(timer);
    }
    autoSaveTimers.clear();
    set({ openFiles: [], activeFilePath: null });
  },

  updateFileContent: (path, content) => {
    set((state) => ({
      openFiles: state.openFiles.map((f) =>
        f.path === path ? { ...f, content, isDirty: true } : f
      ),
    }));

    const existingTimer = autoSaveTimers.get(path);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      autoSaveTimers.delete(path);
    }

    const delayMs = useSettingsStore.getState().autoSaveDelayMs || 1200;
    const targetFile = get().openFiles.find((f) => f.path === path);
    if (
      useSettingsStore.getState().autoSave &&
      targetFile &&
      !targetFile.isPlaceholder &&
      !path.startsWith('virtual://')
    ) {
      const timer = window.setTimeout(() => {
        autoSaveTimers.delete(path);
        const latest = get().openFiles.find((f) => f.path === path);
        if (latest?.isDirty && useSettingsStore.getState().autoSave) {
          void get().saveFile(path, { isAutoSave: true });
        }
      }, delayMs);
      autoSaveTimers.set(path, timer);
    }
  },

  openFileFromDisk: async (filePath: string, options?: { forceReload?: boolean; workspacePath?: string }) => {
    const normalizedTarget = filePath.replace(/\\/g, '/');
    const existing = get().openFiles.find((f) =>
      doesProblemMatchFile(normalizedTarget, f.path, options?.workspacePath)
    );
    if (existing && !existing.isPlaceholder && !options?.forceReload) {
      set({ activeFilePath: existing.path });
      return;
    }

    const ide = (window as any).ideBackend;
    if (ide && ide.fs && ide.fs.readFile) {
      try {
        const res = await ide.fs.readFile(filePath);
        if (res && res.success && typeof res.content === 'string') {
          const fileName = normalizedTarget.split('/').pop() || normalizedTarget;
          get().openFile({
            path: normalizedTarget,
            name: fileName,
            language: getFileLanguage(fileName),
            content: res.content,
            isDirty: false,
            isPlaceholder: false,
          });
          return;
        }
      } catch (e) {
        console.error('Failed reading file from disk:', e);
      }
    }

    // Fallback if backend not ready
    const fileName = normalizedTarget.split('/').pop() || normalizedTarget;
    get().openFile({
      path: normalizedTarget,
      name: fileName,
      language: getFileLanguage(fileName),
      content: `// ${normalizedTarget}\n`,
      isDirty: false,
    });
  },

  reloadOpenFilesFromDisk: async () => {
    const ide = (window as any).ideBackend;
    if (!ide?.fs?.readFile) return;
    const currentFiles = get().openFiles;
    for (const file of currentFiles) {
      if (file.path.startsWith('virtual://')) continue;
      try {
        const res = await ide.fs.readFile(file.path);
        if (res?.success && typeof res.content === 'string') {
          set((state) => ({
            openFiles: state.openFiles.map((f) =>
              f.path === file.path ? { ...f, content: res.content, isDirty: false, isPlaceholder: false } : f
            ),
          }));
        }
      } catch {
        // Ignore files that no longer exist on disk
      }
    }
  },

  hydrateWorkspaceFiles: async () => {
    const ide = (window as any).ideBackend;
    if (!ide?.fs?.readFile) return;

    const candidates = ['src/main.cpp', 'platformio.ini'];
    const loaded: EditorFile[] = [];

    for (const relPath of candidates) {
      try {
        const res = await ide.fs.readFile(relPath);
        if (res?.success && typeof res.content === 'string') {
          const fileName = relPath.split('/').pop() || relPath;
          loaded.push({
            path: relPath,
            name: fileName,
            language: getFileLanguage(fileName),
            content: res.content,
            isDirty: false,
            isPlaceholder: false,
          });
        }
      } catch {
        // Ignore missing default candidates in custom workspaces
      }
    }

    set((state) => {
      const nonPlaceholders = state.openFiles.filter((f) => !f.isPlaceholder || f.isDirty);
      const merged = [...nonPlaceholders];
      for (const file of loaded) {
        if (!merged.some((existing) => existing.path === file.path)) {
          merged.push(file);
        }
      }
      const hasCurrentActive = merged.some((f) => f.path === state.activeFilePath);
      return {
        openFiles: merged,
        activeFilePath: hasCurrentActive ? state.activeFilePath : merged[0]?.path || null,
      };
    });
  },

  createNewFileTab: async (fileName) => {
    let resolvedName = fileName;
    if (!resolvedName) {
      const openPaths = new Set(get().openFiles.map((f) => f.path));
      let index = 1;
      resolvedName = 'Untitled.cpp';
      while (openPaths.has(`src/${resolvedName}`)) {
        index += 1;
        resolvedName = `Untitled-${index}.cpp`;
      }
    }
    const newPath = `src/${resolvedName}`;

    get().openFile({
      path: newPath,
      name: resolvedName,
      language: getFileLanguage(resolvedName),
      content: `// ${resolvedName}\n#include <Arduino.h>\n\n`,
      isDirty: true,
    });
  },

  saveFile: async (path: string, options?: { isAutoSave?: boolean }) => {
    clearAutoSaveTimer(path);
    const file = get().openFiles.find((f) => f.path === path);
    if (!file) return false;
    const contentToSave = prepareContentForSave(file.content, options?.isAutoSave);
    const ide = (window as any).ideBackend;
    if (ide && ide.fs && ide.fs.writeFile) {
      try {
        const result = await ide.fs.writeFile(file.path, contentToSave);
        if (result && result.success === false) throw new Error(result.error || 'File write failed');
      } catch (e) {
        console.error('Failed writing file to disk:', e);
        return false;
      }
    } else if (!ide?.fs?.writeFile) {
      console.warn('File save skipped: filesystem backend is unavailable');
      return false;
    }
    set((state) => ({
      openFiles: state.openFiles.map((f) =>
        f.path === path ? { ...f, content: contentToSave, isDirty: false } : f
      ),
    }));
    return true;
  },

  saveAll: async () => {
    const ide = (window as any).ideBackend;
    const dirtyFiles = get().openFiles.filter((f) => f.isDirty);
    if (dirtyFiles.length === 0) return true;
    if (!ide?.fs?.writeFile) return false;

    let allSaved = true;
    for (const f of dirtyFiles) {
      clearAutoSaveTimer(f.path);
      const contentToSave = prepareContentForSave(f.content, false);
      try {
        const result = await ide.fs.writeFile(f.path, contentToSave);
        if (result && result.success === false) throw new Error(result.error || 'File write failed');
        set((state) => ({
          openFiles: state.openFiles.map((openFile) =>
            openFile.path === f.path ? { ...openFile, content: contentToSave, isDirty: false } : openFile
          ),
        }));
      } catch (e) {
        allSaved = false;
        console.error(`Failed writing ${f.path}:`, e);
      }
    }
    return allSaved;
  },

  clearAllAutoSaveTimers: () => {
    for (const timer of autoSaveTimers.values()) {
      window.clearTimeout(timer);
    }
    autoSaveTimers.clear();
  },

  setActiveFile: (path) => set({ activeFilePath: path }),
  setCursorPosition: (pos) => set({ cursorPosition: pos }),
  setProblems: (problems) => set({ problems }),
  clearProblems: () => set({ problems: [] }),
}));

useSettingsStore.subscribe((state, prevState) => {
  if (state.autoSave === prevState.autoSave) return;
  const editor = useEditorStore.getState();
  if (!state.autoSave) {
    editor.clearAllAutoSaveTimers();
    return;
  }
  for (const file of editor.openFiles) {
    if (file.isDirty && !file.isPlaceholder && !file.path.startsWith('virtual://')) {
      void editor.saveFile(file.path, { isAutoSave: true });
    }
  }
});
