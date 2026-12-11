import { create } from 'zustand';
import { EditorFile, CursorPosition, ProblemItem } from '../types/editor';
import { getFileLanguage } from '../utils/fileLanguage';

interface EditorStore {
  openFiles: EditorFile[];
  activeFilePath: string | null;
  cursorPosition: CursorPosition;
  problems: ProblemItem[];
  openFile: (file: Omit<EditorFile, 'isDirty'> & { isDirty?: boolean }) => void;
  openFileFromDisk: (filePath: string) => Promise<void>;
  hydrateWorkspaceFiles: () => Promise<void>;
  closeFile: (path: string) => void;
  closeOtherFiles: (path: string) => void;
  closeAllFiles: () => void;
  updateFileContent: (path: string, content: string) => void;
  saveFile: (path: string) => Promise<void>;
  saveAll: () => Promise<void>;
  createNewFileTab: (fileName?: string) => Promise<void>;
  setActiveFile: (path: string) => void;
  setCursorPosition: (pos: CursorPosition) => void;
  setProblems: (problems: ProblemItem[]) => void;
  clearProblems: () => void;
}

const INITIAL_FILES: EditorFile[] = [
  {
    path: 'src/main.cpp',
    name: 'main.cpp',
    language: 'cpp',
    isDirty: false,
    isPlaceholder: true,
    content: `#include <Arduino.h>

// Turbo IDE Embedded Workspace - Core Initialization
void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("[SYSTEM] ESP32 target initialized.");
  Serial.println("[SYSTEM] Ready for telemetry and sensor acquisition.");
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);

  // Simulated telemetry for the Serial Plotter (Channel 1, Channel 2, Channel 3)
  float temp = 24.5 + sin(millis() / 2000.0) * 3.5;
  float humidity = 55.0 + cos(millis() / 3000.0) * 10.0;
  float pressure = 1013.25 + sin(millis() / 5000.0) * 5.0;

  Serial.printf("%.2f,%.2f,%.2f\\n", temp, humidity, pressure);
}
`,
  },
  {
    path: 'platformio.ini',
    name: 'platformio.ini',
    language: 'ini',
    isDirty: false,
    isPlaceholder: true,
    content: `[env:esp32dev]
platform = espressif32
board = esp32dev
framework = arduino
monitor_speed = 115200
upload_speed = 921600
build_flags = 
    -D CORE_DEBUG_LEVEL=3
lib_deps = 
    bblanchon/ArduinoJson @ ^6.21.3
    knolleary/PubSubClient @ ^2.8
`,
  },
];

export const useEditorStore = create<EditorStore>((set, get) => ({
  openFiles: INITIAL_FILES,
  activeFilePath: 'src/main.cpp',
  cursorPosition: { lineNumber: 1, column: 1 },
  problems: [
    {
      id: 'p1',
      severity: 'info',
      message: 'LED_BUILTIN may be defined as GPIO 2 on standard ESP32 boards.',
      file: 'src/main.cpp',
      line: 9,
      column: 11,
      source: 'C/C++ IntelliSense',
    },
  ],

  openFile: (file) =>
    set((state) => {
      const existing = state.openFiles.find((f) => f.path === file.path);
      if (existing) {
        if (existing.isPlaceholder && !file.isPlaceholder) {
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

  closeFile: (path) =>
    set((state) => {
      const newFiles = state.openFiles.filter((f) => f.path !== path);
      let newActive = state.activeFilePath;
      if (state.activeFilePath === path) {
        newActive = newFiles.length > 0 ? newFiles[newFiles.length - 1].path : null;
      }
      return { openFiles: newFiles, activeFilePath: newActive };
    }),

  closeOtherFiles: (path) =>
    set((state) => ({
      openFiles: state.openFiles.filter((f) => f.path === path),
      activeFilePath: path,
    })),

  closeAllFiles: () => set({ openFiles: [], activeFilePath: null }),

  updateFileContent: (path, content) =>
    set((state) => ({
      openFiles: state.openFiles.map((f) =>
        f.path === path ? { ...f, content, isDirty: true } : f
      ),
    })),

  openFileFromDisk: async (filePath: string) => {
    const normalizedTarget = filePath.replace(/\\/g, '/');
    const existing = get().openFiles.find(
      (f) => f.path.replace(/\\/g, '/') === normalizedTarget
    );
    if (existing && !existing.isPlaceholder) {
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

  createNewFileTab: async (fileName = 'Untitled.cpp') => {
    const newPath = `src/${fileName}`;

    get().openFile({
      path: newPath,
      name: fileName,
      language: getFileLanguage(fileName),
      content: `// ${fileName}\n#include <Arduino.h>\n\n`,
      isDirty: true,
    });
  },

  saveFile: async (path: string) => {
    const file = get().openFiles.find((f) => f.path === path);
    if (file) {
      const ide = (window as any).ideBackend;
      if (ide && ide.fs && ide.fs.writeFile) {
        try {
          const result = await ide.fs.writeFile(file.path, file.content);
          if (result && result.success === false) throw new Error(result.error || 'File write failed');
        } catch (e) {
          console.error('Failed writing file to disk:', e);
          return;
        }
      } else if (!ide?.fs?.writeFile) {
        console.warn('File save skipped: filesystem backend is unavailable');
        return;
      }
      set((state) => ({
        openFiles: state.openFiles.map((f) =>
          f.path === path ? { ...f, isDirty: false } : f
        ),
      }));
    }
  },

  saveAll: async () => {
    const ide = (window as any).ideBackend;
    for (const f of get().openFiles) {
      if (f.isDirty) {
        if (ide?.fs?.writeFile) {
          try {
            const result = await ide.fs.writeFile(f.path, f.content);
            if (result && result.success === false) throw new Error(result.error || 'File write failed');
            set((state) => ({
              openFiles: state.openFiles.map((openFile) =>
                openFile.path === f.path ? { ...openFile, isDirty: false } : openFile
              ),
            }));
          } catch (e) {
            console.error(`Failed writing ${f.path}:`, e);
          }
        }
      }
    }
  },

  setActiveFile: (path) => set({ activeFilePath: path }),
  setCursorPosition: (pos) => set({ cursorPosition: pos }),
  setProblems: (problems) => set({ problems }),
  clearProblems: () => set({ problems: [] }),
}));
