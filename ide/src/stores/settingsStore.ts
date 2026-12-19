import { create } from 'zustand';
import { CodeFontId, ThemeMode, UiFontId } from '../types/workbench';
import { LineEnding } from '../types/device';
import { getCodeFontDefinition, getUiFontDefinition } from '../themes/fontRegistry';

export type RenderWhitespaceMode = 'none' | 'selection' | 'boundary' | 'all';
export type SerialTimestampFormat = 'time-ms' | 'time' | 'delta';

export const DEFAULT_SERIAL_QUICK_COMMANDS = 'status, csq, net, test, play, vol 80, mute, unmute';

function readStoredBool(key: string, fallback: boolean): boolean {
  const raw = localStorage.getItem(key);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

function readStoredNumber(key: string, fallback: number, min: number, max: number): number {
  const raw = localStorage.getItem(key);
  if (raw === null || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function readStoredEnum<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  const raw = localStorage.getItem(key);
  return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

interface SettingsStore {
  // Appearance & Typography
  theme: ThemeMode;
  uiFontFamily: UiFontId;
  codeFontFamily: CodeFontId;
  nightLightEnabled: boolean;
  nightLightIntensity: number;
  uiFontSize: number;
  uiZoomLevel: number;

  // Embedded C/C++ Editor & Saving
  editorFontSize: number;
  editorLineHeight: number;
  minimap: boolean;
  lineNumbers: boolean;
  wordWrap: boolean;
  tabSize: number;
  insertSpaces: boolean;
  renderWhitespace: RenderWhitespaceMode;
  stickyScroll: boolean;
  bracketGuides: boolean;
  autoSave: boolean;
  autoSaveDelayMs: number;
  formatOnSave: boolean;
  trimTrailingWhitespace: boolean;
  insertFinalNewline: boolean;

  // Build, Flash & Firmware Safety
  saveBeforeBuild: boolean;
  autoReconnectSerialAfterUpload: boolean;
  autoOpenBuildMonitor: boolean;
  buildAutoScrollDefault: boolean;
  defaultUploadSpeed: number;
  ramWarningThreshold: number;
  flashWarningThreshold: number;

  // Serial Monitor & Telemetry Plotter
  defaultBaudRate: number;
  defaultLineEnding: LineEnding;
  serialAutoScrollDefault: boolean;
  serialShowTimestamps: boolean;
  serialTimestampFormat: SerialTimestampFormat;
  serialLocalEcho: boolean;
  serialHexView: boolean;
  serialBufferSize: number;
  plotterMaxSamples: number;
  serialQuickCommands: string;

  // Setters
  setTheme: (theme: ThemeMode) => void;
  setUiFontFamily: (font: UiFontId) => void;
  setCodeFontFamily: (font: CodeFontId) => void;
  setNightLightEnabled: (enabled: boolean) => void;
  setNightLightIntensity: (intensity: number) => void;
  toggleNightLight: () => void;
  setUiFontSize: (size: number) => void;
  setUiZoom: (zoom: number) => void;
  resetFontSizes: () => void;
  setEditorFontSize: (size: number) => void;
  setEditorLineHeight: (height: number) => void;
  setMinimap: (enabled: boolean) => void;
  setLineNumbers: (enabled: boolean) => void;
  setWordWrap: (enabled: boolean) => void;
  setTabSize: (size: number) => void;
  setInsertSpaces: (enabled: boolean) => void;
  setRenderWhitespace: (mode: RenderWhitespaceMode) => void;
  setStickyScroll: (enabled: boolean) => void;
  setBracketGuides: (enabled: boolean) => void;
  setAutoSave: (enabled: boolean) => void;
  setAutoSaveDelayMs: (delayMs: number) => void;
  setFormatOnSave: (enabled: boolean) => void;
  setTrimTrailingWhitespace: (enabled: boolean) => void;
  setInsertFinalNewline: (enabled: boolean) => void;

  setSaveBeforeBuild: (enabled: boolean) => void;
  setAutoReconnectSerialAfterUpload: (enabled: boolean) => void;
  setAutoOpenBuildMonitor: (enabled: boolean) => void;
  setBuildAutoScrollDefault: (enabled: boolean) => void;
  setDefaultUploadSpeed: (speed: number) => void;
  setRamWarningThreshold: (pct: number) => void;
  setFlashWarningThreshold: (pct: number) => void;

  setDefaultBaudRate: (baud: number) => void;
  setDefaultLineEnding: (ending: LineEnding) => void;
  setSerialAutoScrollDefault: (enabled: boolean) => void;
  setSerialShowTimestamps: (show: boolean) => void;
  setSerialTimestampFormat: (format: SerialTimestampFormat) => void;
  setSerialLocalEcho: (echo: boolean) => void;
  setSerialHexView: (hex: boolean) => void;
  setSerialBufferSize: (size: number) => void;
  setPlotterMaxSamples: (samples: number) => void;
  setSerialQuickCommands: (commands: string) => void;

  exportSettingsJson: () => string;
  importSettingsJson: (jsonText: string) => { success: boolean; error?: string };
  resetEmbeddedDefaults: () => void;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  theme:
    localStorage.getItem('ide-theme-version') === '6'
      ? ((localStorage.getItem('ide-theme') || 'dark') as ThemeMode)
      : 'dark',
  uiFontFamily: (localStorage.getItem('ide-ui-font-family') as UiFontId) || 'segoe-variable',
  codeFontFamily: (localStorage.getItem('ide-code-font-family') as CodeFontId) || 'cascadia-code',
  nightLightEnabled: localStorage.getItem('ide-night-light-enabled') === 'true',
  nightLightIntensity: (() => {
    const raw = Number(localStorage.getItem('ide-night-light-intensity'));
    return Number.isFinite(raw) && raw > 0 ? Math.max(5, Math.min(100, raw)) : 40;
  })(),
  uiFontSize:
    localStorage.getItem('ide-ui-font-size-version') === '2'
      ? Math.max(12, Math.min(22, Number(localStorage.getItem('ide-ui-font-size')) || 14))
      : 14,
  uiZoomLevel:
    localStorage.getItem('ide-zoom-version') === '2'
      ? Number(localStorage.getItem('ide-zoom-level')) || 1
      : 1,

  editorFontSize: readStoredNumber('ide-editor-font-size', 14, 10, 28),
  editorLineHeight: readStoredNumber('ide-editor-line-height', 22, 16, 36),
  minimap: readStoredBool('ide-minimap', true),
  lineNumbers: readStoredBool('ide-line-numbers', true),
  wordWrap: readStoredBool('ide-word-wrap', false),
  tabSize: readStoredNumber('ide-tab-size', 2, 2, 8),
  insertSpaces: readStoredBool('ide-insert-spaces', true),
  renderWhitespace: readStoredEnum(
    'ide-render-whitespace',
    ['none', 'selection', 'boundary', 'all'] as const,
    'selection'
  ),
  stickyScroll: readStoredBool('ide-sticky-scroll', true),
  bracketGuides: readStoredBool('ide-bracket-guides', true),
  autoSave: readStoredBool('ide-auto-save', true),
  autoSaveDelayMs: readStoredNumber('ide-auto-save-delay', 1200, 400, 10000),
  formatOnSave: readStoredBool('ide-format-on-save', true),
  trimTrailingWhitespace: readStoredBool('ide-trim-trailing-whitespace', true),
  insertFinalNewline: readStoredBool('ide-insert-final-newline', true),

  saveBeforeBuild: readStoredBool('ide-save-before-build', true),
  autoReconnectSerialAfterUpload: readStoredBool('ide-auto-reconnect-serial', true),
  autoOpenBuildMonitor: readStoredBool('ide-auto-open-build-monitor', true),
  buildAutoScrollDefault: readStoredBool('ide-build-auto-scroll', true),
  defaultUploadSpeed: readStoredNumber('ide-default-upload-speed', 921600, 9600, 2000000),
  ramWarningThreshold: readStoredNumber('ide-ram-warn-threshold', 80, 50, 98),
  flashWarningThreshold: readStoredNumber('ide-flash-warn-threshold', 85, 50, 98),

  defaultBaudRate: readStoredNumber('ide-default-baud', 115200, 300, 2000000),
  defaultLineEnding: readStoredEnum(
    'ide-default-line-ending',
    ['both', 'nl', 'cr', 'none'] as const,
    'both'
  ),
  serialAutoScrollDefault: readStoredBool('ide-serial-auto-scroll', true),
  serialShowTimestamps: readStoredBool('ide-serial-timestamps', true),
  serialTimestampFormat: readStoredEnum(
    'ide-serial-timestamp-format',
    ['time-ms', 'time', 'delta'] as const,
    'time-ms'
  ),
  serialLocalEcho: readStoredBool('ide-serial-local-echo', true),
  serialHexView: readStoredBool('ide-serial-hex-view', false),
  serialBufferSize: readStoredNumber('ide-serial-buffer-size', 500, 100, 5000),
  plotterMaxSamples: readStoredNumber('ide-plotter-max-samples', 200, 50, 2000),
  serialQuickCommands:
    localStorage.getItem('ide-serial-quick-commands') ?? DEFAULT_SERIAL_QUICK_COMMANDS,

  setTheme: (theme) => {
    localStorage.setItem('ide-theme', theme);
    localStorage.setItem('ide-theme-version', '6');
    document.body.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    set({ theme });
  },

  setUiFontFamily: (uiFontFamily) => {
    const def = getUiFontDefinition(uiFontFamily);
    localStorage.setItem('ide-ui-font-family', def.id);
    document.documentElement.style.setProperty('--font-ui', def.stack);
    document.documentElement.style.setProperty('--font-display', def.displayStack);
    set({ uiFontFamily: def.id });
  },

  setCodeFontFamily: (codeFontFamily) => {
    const def = getCodeFontDefinition(codeFontFamily);
    localStorage.setItem('ide-code-font-family', def.id);
    document.documentElement.style.setProperty('--font-code', def.stack);
    set({ codeFontFamily: def.id });
  },

  setNightLightEnabled: (nightLightEnabled) => {
    localStorage.setItem('ide-night-light-enabled', String(nightLightEnabled));
    set({ nightLightEnabled });
  },

  setNightLightIntensity: (intensity) => {
    const clamped = Math.max(5, Math.min(100, Math.round(intensity)));
    localStorage.setItem('ide-night-light-intensity', String(clamped));
    set({ nightLightIntensity: clamped });
  },

  toggleNightLight: () => {
    set((state) => {
      const next = !state.nightLightEnabled;
      localStorage.setItem('ide-night-light-enabled', String(next));
      return { nightLightEnabled: next };
    });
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
    const defaultUiFont = getUiFontDefinition('segoe-variable');
    const defaultCodeFont = getCodeFontDefinition('cascadia-code');
    localStorage.removeItem('ide-ui-font-size');
    localStorage.removeItem('ide-ui-font-size-version');
    localStorage.removeItem('ide-ui-font-family');
    localStorage.removeItem('ide-code-font-family');
    localStorage.removeItem('ide-editor-font-size');
    localStorage.removeItem('ide-editor-line-height');
    localStorage.setItem('ide-zoom-level', '1');
    localStorage.setItem('ide-zoom-version', '2');
    (document.documentElement.style as any).zoom = '1';
    document.documentElement.style.setProperty('--ui-font-size', '14px');
    document.documentElement.style.setProperty('--ui-scale', '1');
    document.documentElement.style.setProperty('--font-ui', defaultUiFont.stack);
    document.documentElement.style.setProperty('--font-display', defaultUiFont.displayStack);
    document.documentElement.style.setProperty('--font-code', defaultCodeFont.stack);
    set({
      uiFontSize: 14,
      editorFontSize: 14,
      editorLineHeight: 22,
      uiZoomLevel: 1,
      uiFontFamily: defaultUiFont.id,
      codeFontFamily: defaultCodeFont.id,
    });
  },

  setEditorFontSize: (size) => {
    const clamped = Math.max(10, Math.min(28, Math.round(size)));
    localStorage.setItem('ide-editor-font-size', String(clamped));
    set({ editorFontSize: clamped });
  },
  setEditorLineHeight: (height) => {
    const clamped = Math.max(16, Math.min(36, Math.round(height)));
    localStorage.setItem('ide-editor-line-height', String(clamped));
    set({ editorLineHeight: clamped });
  },
  setMinimap: (minimap) => {
    localStorage.setItem('ide-minimap', String(minimap));
    set({ minimap });
  },
  setLineNumbers: (lineNumbers) => {
    localStorage.setItem('ide-line-numbers', String(lineNumbers));
    set({ lineNumbers });
  },
  setWordWrap: (wordWrap) => {
    localStorage.setItem('ide-word-wrap', String(wordWrap));
    set({ wordWrap });
  },
  setTabSize: (size) => {
    const valid = [2, 4, 8].includes(Number(size)) ? Number(size) : 2;
    localStorage.setItem('ide-tab-size', String(valid));
    set({ tabSize: valid });
  },
  setInsertSpaces: (insertSpaces) => {
    localStorage.setItem('ide-insert-spaces', String(insertSpaces));
    set({ insertSpaces });
  },
  setRenderWhitespace: (renderWhitespace) => {
    localStorage.setItem('ide-render-whitespace', renderWhitespace);
    set({ renderWhitespace });
  },
  setStickyScroll: (stickyScroll) => {
    localStorage.setItem('ide-sticky-scroll', String(stickyScroll));
    set({ stickyScroll });
  },
  setBracketGuides: (bracketGuides) => {
    localStorage.setItem('ide-bracket-guides', String(bracketGuides));
    set({ bracketGuides });
  },
  setAutoSave: (autoSave) => {
    localStorage.setItem('ide-auto-save', String(autoSave));
    set({ autoSave });
  },
  setAutoSaveDelayMs: (delayMs) => {
    const clamped = Math.max(400, Math.min(10000, Math.round(delayMs)));
    localStorage.setItem('ide-auto-save-delay', String(clamped));
    set({ autoSaveDelayMs: clamped });
  },
  setFormatOnSave: (formatOnSave) => {
    localStorage.setItem('ide-format-on-save', String(formatOnSave));
    set({ formatOnSave });
  },
  setTrimTrailingWhitespace: (trimTrailingWhitespace) => {
    localStorage.setItem('ide-trim-trailing-whitespace', String(trimTrailingWhitespace));
    set({ trimTrailingWhitespace });
  },
  setInsertFinalNewline: (insertFinalNewline) => {
    localStorage.setItem('ide-insert-final-newline', String(insertFinalNewline));
    set({ insertFinalNewline });
  },

  setSaveBeforeBuild: (saveBeforeBuild) => {
    localStorage.setItem('ide-save-before-build', String(saveBeforeBuild));
    set({ saveBeforeBuild });
  },
  setAutoReconnectSerialAfterUpload: (autoReconnectSerialAfterUpload) => {
    localStorage.setItem('ide-auto-reconnect-serial', String(autoReconnectSerialAfterUpload));
    set({ autoReconnectSerialAfterUpload });
  },
  setAutoOpenBuildMonitor: (autoOpenBuildMonitor) => {
    localStorage.setItem('ide-auto-open-build-monitor', String(autoOpenBuildMonitor));
    set({ autoOpenBuildMonitor });
  },
  setBuildAutoScrollDefault: (buildAutoScrollDefault) => {
    localStorage.setItem('ide-build-auto-scroll', String(buildAutoScrollDefault));
    set({ buildAutoScrollDefault });
  },
  setDefaultUploadSpeed: (speed) => {
    const valid = Number(speed) || 921600;
    localStorage.setItem('ide-default-upload-speed', String(valid));
    set({ defaultUploadSpeed: valid });
  },
  setRamWarningThreshold: (pct) => {
    const clamped = Math.max(50, Math.min(98, Math.round(pct)));
    localStorage.setItem('ide-ram-warn-threshold', String(clamped));
    set({ ramWarningThreshold: clamped });
  },
  setFlashWarningThreshold: (pct) => {
    const clamped = Math.max(50, Math.min(98, Math.round(pct)));
    localStorage.setItem('ide-flash-warn-threshold', String(clamped));
    set({ flashWarningThreshold: clamped });
  },

  setDefaultBaudRate: (baud) => {
    const valid = Number(baud) || 115200;
    localStorage.setItem('ide-default-baud', String(valid));
    set({ defaultBaudRate: valid });
  },
  setDefaultLineEnding: (defaultLineEnding) => {
    localStorage.setItem('ide-default-line-ending', defaultLineEnding);
    set({ defaultLineEnding });
  },
  setSerialAutoScrollDefault: (serialAutoScrollDefault) => {
    localStorage.setItem('ide-serial-auto-scroll', String(serialAutoScrollDefault));
    set({ serialAutoScrollDefault });
  },
  setSerialShowTimestamps: (serialShowTimestamps) => {
    localStorage.setItem('ide-serial-timestamps', String(serialShowTimestamps));
    set({ serialShowTimestamps });
  },
  setSerialTimestampFormat: (serialTimestampFormat) => {
    localStorage.setItem('ide-serial-timestamp-format', serialTimestampFormat);
    set({ serialTimestampFormat });
  },
  setSerialLocalEcho: (serialLocalEcho) => {
    localStorage.setItem('ide-serial-local-echo', String(serialLocalEcho));
    set({ serialLocalEcho });
  },
  setSerialHexView: (serialHexView) => {
    localStorage.setItem('ide-serial-hex-view', String(serialHexView));
    set({ serialHexView });
  },
  setSerialBufferSize: (size) => {
    const clamped = Math.max(100, Math.min(5000, Math.round(size)));
    localStorage.setItem('ide-serial-buffer-size', String(clamped));
    set({ serialBufferSize: clamped });
  },
  setPlotterMaxSamples: (samples) => {
    const clamped = Math.max(50, Math.min(2000, Math.round(samples)));
    localStorage.setItem('ide-plotter-max-samples', String(clamped));
    set({ plotterMaxSamples: clamped });
  },
  setSerialQuickCommands: (serialQuickCommands) => {
    localStorage.setItem('ide-serial-quick-commands', serialQuickCommands);
    set({ serialQuickCommands });
  },

  exportSettingsJson: () => {
    const s = get();
    return JSON.stringify(
      {
        theme: s.theme,
        uiFontFamily: s.uiFontFamily,
        codeFontFamily: s.codeFontFamily,
        nightLightEnabled: s.nightLightEnabled,
        nightLightIntensity: s.nightLightIntensity,
        uiFontSize: s.uiFontSize,
        uiZoomLevel: s.uiZoomLevel,
        editorFontSize: s.editorFontSize,
        editorLineHeight: s.editorLineHeight,
        minimap: s.minimap,
        lineNumbers: s.lineNumbers,
        wordWrap: s.wordWrap,
        tabSize: s.tabSize,
        insertSpaces: s.insertSpaces,
        renderWhitespace: s.renderWhitespace,
        stickyScroll: s.stickyScroll,
        bracketGuides: s.bracketGuides,
        autoSave: s.autoSave,
        autoSaveDelayMs: s.autoSaveDelayMs,
        trimTrailingWhitespace: s.trimTrailingWhitespace,
        insertFinalNewline: s.insertFinalNewline,
        saveBeforeBuild: s.saveBeforeBuild,
        autoReconnectSerialAfterUpload: s.autoReconnectSerialAfterUpload,
        autoOpenBuildMonitor: s.autoOpenBuildMonitor,
        buildAutoScrollDefault: s.buildAutoScrollDefault,
        defaultUploadSpeed: s.defaultUploadSpeed,
        ramWarningThreshold: s.ramWarningThreshold,
        flashWarningThreshold: s.flashWarningThreshold,
        defaultBaudRate: s.defaultBaudRate,
        defaultLineEnding: s.defaultLineEnding,
        serialAutoScrollDefault: s.serialAutoScrollDefault,
        serialShowTimestamps: s.serialShowTimestamps,
        serialTimestampFormat: s.serialTimestampFormat,
        serialLocalEcho: s.serialLocalEcho,
        serialHexView: s.serialHexView,
        serialBufferSize: s.serialBufferSize,
        plotterMaxSamples: s.plotterMaxSamples,
        serialQuickCommands: s.serialQuickCommands,
      },
      null,
      2
    );
  },

  importSettingsJson: (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { success: false, error: 'Profile must be a JSON object.' };
      }
      const s = get();
      if (typeof parsed.theme === 'string') s.setTheme(parsed.theme as ThemeMode);
      if (typeof parsed.uiFontFamily === 'string') s.setUiFontFamily(parsed.uiFontFamily as UiFontId);
      if (typeof parsed.codeFontFamily === 'string') s.setCodeFontFamily(parsed.codeFontFamily as CodeFontId);
      if (typeof parsed.nightLightEnabled === 'boolean') s.setNightLightEnabled(parsed.nightLightEnabled);
      if (typeof parsed.nightLightIntensity === 'number') s.setNightLightIntensity(parsed.nightLightIntensity);
      if (typeof parsed.uiFontSize === 'number') s.setUiFontSize(parsed.uiFontSize);
      if (typeof parsed.uiZoomLevel === 'number') s.setUiZoom(parsed.uiZoomLevel);
      if (typeof parsed.editorFontSize === 'number') s.setEditorFontSize(parsed.editorFontSize);
      if (typeof parsed.editorLineHeight === 'number') s.setEditorLineHeight(parsed.editorLineHeight);
      if (typeof parsed.minimap === 'boolean') s.setMinimap(parsed.minimap);
      if (typeof parsed.lineNumbers === 'boolean') s.setLineNumbers(parsed.lineNumbers);
      if (typeof parsed.wordWrap === 'boolean') s.setWordWrap(parsed.wordWrap);
      if (typeof parsed.tabSize === 'number') s.setTabSize(parsed.tabSize);
      if (typeof parsed.insertSpaces === 'boolean') s.setInsertSpaces(parsed.insertSpaces);
      if (['none', 'selection', 'boundary', 'all'].includes(parsed.renderWhitespace)) {
        s.setRenderWhitespace(parsed.renderWhitespace);
      }
      if (typeof parsed.stickyScroll === 'boolean') s.setStickyScroll(parsed.stickyScroll);
      if (typeof parsed.bracketGuides === 'boolean') s.setBracketGuides(parsed.bracketGuides);
      if (typeof parsed.autoSave === 'boolean') s.setAutoSave(parsed.autoSave);
      if (typeof parsed.autoSaveDelayMs === 'number') s.setAutoSaveDelayMs(parsed.autoSaveDelayMs);
      if (typeof parsed.trimTrailingWhitespace === 'boolean') {
        s.setTrimTrailingWhitespace(parsed.trimTrailingWhitespace);
      }
      if (typeof parsed.insertFinalNewline === 'boolean') s.setInsertFinalNewline(parsed.insertFinalNewline);
      if (typeof parsed.saveBeforeBuild === 'boolean') s.setSaveBeforeBuild(parsed.saveBeforeBuild);
      if (typeof parsed.autoReconnectSerialAfterUpload === 'boolean') {
        s.setAutoReconnectSerialAfterUpload(parsed.autoReconnectSerialAfterUpload);
      }
      if (typeof parsed.autoOpenBuildMonitor === 'boolean') {
        s.setAutoOpenBuildMonitor(parsed.autoOpenBuildMonitor);
      }
      if (typeof parsed.buildAutoScrollDefault === 'boolean') {
        s.setBuildAutoScrollDefault(parsed.buildAutoScrollDefault);
      }
      if (typeof parsed.defaultUploadSpeed === 'number') s.setDefaultUploadSpeed(parsed.defaultUploadSpeed);
      if (typeof parsed.ramWarningThreshold === 'number') s.setRamWarningThreshold(parsed.ramWarningThreshold);
      if (typeof parsed.flashWarningThreshold === 'number') s.setFlashWarningThreshold(parsed.flashWarningThreshold);
      if (typeof parsed.defaultBaudRate === 'number') s.setDefaultBaudRate(parsed.defaultBaudRate);
      if (['both', 'nl', 'cr', 'none'].includes(parsed.defaultLineEnding)) {
        s.setDefaultLineEnding(parsed.defaultLineEnding);
      }
      if (typeof parsed.serialAutoScrollDefault === 'boolean') {
        s.setSerialAutoScrollDefault(parsed.serialAutoScrollDefault);
      }
      if (typeof parsed.serialShowTimestamps === 'boolean') s.setSerialShowTimestamps(parsed.serialShowTimestamps);
      if (['time-ms', 'time', 'delta'].includes(parsed.serialTimestampFormat)) {
        s.setSerialTimestampFormat(parsed.serialTimestampFormat);
      }
      if (typeof parsed.serialLocalEcho === 'boolean') s.setSerialLocalEcho(parsed.serialLocalEcho);
      if (typeof parsed.serialHexView === 'boolean') s.setSerialHexView(parsed.serialHexView);
      if (typeof parsed.serialBufferSize === 'number') s.setSerialBufferSize(parsed.serialBufferSize);
      if (typeof parsed.plotterMaxSamples === 'number') s.setPlotterMaxSamples(parsed.plotterMaxSamples);
      if (typeof parsed.serialQuickCommands === 'string') s.setSerialQuickCommands(parsed.serialQuickCommands);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Invalid JSON profile.',
      };
    }
  },

  resetEmbeddedDefaults: () => {
    const keys = [
      'ide-editor-font-size',
      'ide-editor-line-height',
      'ide-minimap',
      'ide-line-numbers',
      'ide-word-wrap',
      'ide-tab-size',
      'ide-insert-spaces',
      'ide-render-whitespace',
      'ide-sticky-scroll',
      'ide-bracket-guides',
      'ide-auto-save',
      'ide-auto-save-delay',
      'ide-format-on-save',
      'ide-trim-trailing-whitespace',
      'ide-insert-final-newline',
      'ide-save-before-build',
      'ide-auto-reconnect-serial',
      'ide-auto-open-build-monitor',
      'ide-build-auto-scroll',
      'ide-default-upload-speed',
      'ide-ram-warn-threshold',
      'ide-flash-warn-threshold',
      'ide-default-baud',
      'ide-default-line-ending',
      'ide-serial-auto-scroll',
      'ide-serial-timestamps',
      'ide-serial-timestamp-format',
      'ide-serial-local-echo',
      'ide-serial-hex-view',
      'ide-serial-buffer-size',
      'ide-plotter-max-samples',
      'ide-serial-quick-commands',
    ];
    for (const k of keys) localStorage.removeItem(k);
    set({
      editorFontSize: 14,
      editorLineHeight: 22,
      minimap: true,
      lineNumbers: true,
      wordWrap: false,
      tabSize: 2,
      insertSpaces: true,
      renderWhitespace: 'selection',
      stickyScroll: true,
      bracketGuides: true,
      autoSave: true,
      autoSaveDelayMs: 1200,
      formatOnSave: true,
      trimTrailingWhitespace: true,
      insertFinalNewline: true,
      saveBeforeBuild: true,
      autoReconnectSerialAfterUpload: true,
      autoOpenBuildMonitor: true,
      buildAutoScrollDefault: true,
      defaultUploadSpeed: 921600,
      ramWarningThreshold: 80,
      flashWarningThreshold: 85,
      defaultBaudRate: 115200,
      defaultLineEnding: 'both',
      serialAutoScrollDefault: true,
      serialShowTimestamps: true,
      serialTimestampFormat: 'time-ms',
      serialLocalEcho: true,
      serialHexView: false,
      serialBufferSize: 500,
      plotterMaxSamples: 200,
      serialQuickCommands: DEFAULT_SERIAL_QUICK_COMMANDS,
    });
  },
}));
