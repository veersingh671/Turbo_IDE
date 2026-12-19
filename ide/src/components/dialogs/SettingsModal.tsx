import React, { useRef, useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import {
  DEFAULT_SERIAL_QUICK_COMMANDS,
  RenderWhitespaceMode,
  SerialTimestampFormat,
  useSettingsStore,
} from '../../stores/settingsStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useProjectStore } from '../../stores/projectStore';
import { useDebugStore } from '../../stores/debugStore';
import { LineEnding } from '../../types/device';
import { notificationService } from '../../services/notificationService';
import {
  Settings,
  X,
  Palette,
  Type,
  Code,
  Radio,
  SunMoon,
  Cpu,
  HardDrive,
  Bug,
  Download,
  Upload,
  RotateCcw,
} from 'lucide-react';
import { Button } from '../common/Button';
import { THEME_DEFINITIONS, getThemeDefinition } from '../../themes/themeRegistry';
import {
  CODE_FONT_DEFINITIONS,
  UI_FONT_DEFINITIONS,
  getCodeFontDefinition,
  getUiFontDefinition,
} from '../../themes/fontRegistry';

type SettingsCategory = 'theme' | 'fonts' | 'editor' | 'build' | 'serial';

const UPLOAD_SPEED_OPTIONS = [115200, 230400, 460800, 921600];
const SERIAL_BAUD_OPTIONS = [
  { value: 300, label: '300' },
  { value: 1200, label: '1200' },
  { value: 2400, label: '2400' },
  { value: 4800, label: '4800' },
  { value: 9600, label: '9600' },
  { value: 19200, label: '19200' },
  { value: 38400, label: '38400' },
  { value: 57600, label: '57600' },
  { value: 74880, label: '74880 (ESP8266 Boot)' },
  { value: 115200, label: '115200' },
  { value: 230400, label: '230400' },
  { value: 460800, label: '460800' },
  { value: 921600, label: '921600' },
];

export const SettingsModal: React.FC = () => {
  const { settingsModalOpen, setSettingsModalOpen } = useAppStore();
  const {
    theme,
    setTheme,
    uiFontFamily,
    setUiFontFamily,
    codeFontFamily,
    setCodeFontFamily,
    nightLightEnabled,
    setNightLightEnabled,
    nightLightIntensity,
    setNightLightIntensity,
    uiFontSize,
    setUiFontSize,
    uiZoomLevel,
    setUiZoom,
    editorFontSize,
    setEditorFontSize,
    editorLineHeight,
    setEditorLineHeight,
    minimap,
    setMinimap,
    lineNumbers,
    setLineNumbers,
    wordWrap,
    setWordWrap,
    tabSize,
    setTabSize,
    insertSpaces,
    setInsertSpaces,
    renderWhitespace,
    setRenderWhitespace,
    stickyScroll,
    setStickyScroll,
    bracketGuides,
    setBracketGuides,
    autoSave,
    setAutoSave,
    autoSaveDelayMs,
    setAutoSaveDelayMs,
    trimTrailingWhitespace,
    setTrimTrailingWhitespace,
    insertFinalNewline,
    setInsertFinalNewline,
    saveBeforeBuild,
    setSaveBeforeBuild,
    autoReconnectSerialAfterUpload,
    setAutoReconnectSerialAfterUpload,
    autoOpenBuildMonitor,
    setAutoOpenBuildMonitor,
    buildAutoScrollDefault,
    setBuildAutoScrollDefault,
    defaultUploadSpeed,
    setDefaultUploadSpeed,
    ramWarningThreshold,
    setRamWarningThreshold,
    flashWarningThreshold,
    setFlashWarningThreshold,
    defaultBaudRate,
    setDefaultBaudRate,
    defaultLineEnding,
    setDefaultLineEnding,
    serialAutoScrollDefault,
    setSerialAutoScrollDefault,
    serialShowTimestamps,
    setSerialShowTimestamps,
    serialTimestampFormat,
    setSerialTimestampFormat,
    serialLocalEcho,
    setSerialLocalEcho,
    serialHexView,
    setSerialHexView,
    serialBufferSize,
    setSerialBufferSize,
    plotterMaxSamples,
    setPlotterMaxSamples,
    serialQuickCommands,
    setSerialQuickCommands,
    resetFontSizes,
    exportSettingsJson,
    importSettingsJson,
    resetEmbeddedDefaults,
  } = useSettingsStore();

  const boardConfig = useProjectStore((s) => s.boardConfig);
  const setBoardConfig = useProjectStore((s) => s.setBoardConfig);
  const stopOnEntry = useDebugStore((s) => s.stopOnEntry);
  const setStopOnEntry = useDebugStore((s) => s.setStopOnEntry);
  const forwardSerialToMonitor = useDebugStore((s) => s.forwardSerialToMonitor);
  const setForwardSerialToMonitor = useDebugStore((s) => s.setForwardSerialToMonitor);

  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('theme');
  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const importInputRef = useRef<HTMLInputElement>(null);

  if (!settingsModalOpen) return null;

  const activeThemeDef = getThemeDefinition(theme);
  const activeUiFontDef = getUiFontDefinition(uiFontFamily);
  const activeCodeFontDef = getCodeFontDefinition(codeFontFamily);
  const darkCount = THEME_DEFINITIONS.filter((t) => t.tone === 'dark').length;
  const lightCount = THEME_DEFINITIONS.filter((t) => t.tone === 'light').length;
  const visibleThemes = THEME_DEFINITIONS.filter((t) =>
    themeFilter === 'all' ? true : t.tone === themeFilter
  );

  const handleExportProfile = () => {
    const json = exportSettingsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'turbo-ide-settings.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notificationService.success('Exported Turbo IDE settings profile');
  };

  const handleImportProfile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importSettingsJson(text);
      if (res.success) {
        const next = useSettingsStore.getState();
        const device = useDeviceStore.getState();
        if (!device.connection.isConnected) {
          device.setBaudRate(next.defaultBaudRate);
          device.setLineEnding(next.defaultLineEnding);
        }
        device.setAutoScroll(next.serialAutoScrollDefault);
        notificationService.success(`Imported settings from ${file.name}`);
      } else {
        notificationService.error(res.error || 'Could not import settings profile');
      }
    } catch (err) {
      notificationService.error(err instanceof Error ? err.message : 'Failed reading settings file');
    }
  };

  const handleResetEmbedded = () => {
    resetEmbeddedDefaults();
    const next = useSettingsStore.getState();
    const device = useDeviceStore.getState();
    if (!device.connection.isConnected) {
      device.setBaudRate(next.defaultBaudRate);
      device.setLineEnding(next.defaultLineEnding);
    }
    device.setAutoScroll(next.serialAutoScrollDefault);
    notificationService.info('Restored embedded editor, build, and serial defaults');
  };

  const categories: Array<{ id: SettingsCategory; label: string; icon: React.ReactNode }> = [
    { id: 'theme', label: 'Theme', icon: <Palette size={14} /> },
    { id: 'fonts', label: 'Fonts', icon: <Type size={14} /> },
    { id: 'editor', label: 'Editor', icon: <Code size={14} /> },
    { id: 'build', label: 'Build & Flash', icon: <Cpu size={14} /> },
    { id: 'serial', label: 'Serial & Plotter', icon: <Radio size={14} /> },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={() => setSettingsModalOpen(false)}
    >
      <div
        style={{
          width: '680px',
          height: '460px',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.6)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
        className="settings-modal animate-fadeIn"
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18} color="var(--accent-primary)" />
            <span style={{ fontSize: '15px', fontWeight: 600 }}>Preferences: Settings</span>
          </div>
          <button type="button" onClick={() => setSettingsModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Body Split */}
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          {/* Categories Sidebar */}
          <div
            className="settings-categories"
            style={{
              width: '180px',
              borderRight: '1px solid var(--border-primary)',
              backgroundColor: 'var(--bg-main)',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              overflowY: 'auto',
              flexShrink: 0,
            }}
          >
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-small)',
                  backgroundColor: activeCategory === cat.id ? 'var(--bg-hover)' : 'transparent',
                  color: activeCategory === cat.id ? 'var(--accent-primary)' : 'var(--text-primary)',
                  fontSize: '12px',
                  textAlign: 'left',
                }}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {/* Settings Fields */}
          <div className="settings-content" style={{ flex: 1, minWidth: 0, minHeight: 0, padding: '16px', overflowY: 'auto' }}>
            {activeCategory === 'theme' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <div className="theme-picker-header">
                    <div>
                      <div className="settings-section-title" style={{ marginBottom: '2px' }}>
                        Color Theme
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Active: <strong style={{ color: 'var(--text-primary)' }}>{activeThemeDef.name}</strong> ({activeThemeDef.tone})
                      </div>
                    </div>

                    <div className="theme-tone-filters" role="tablist" aria-label="Filter themes by tone">
                      {(
                        [
                          { id: 'all', label: `All (${THEME_DEFINITIONS.length})` },
                          { id: 'dark', label: `Dark (${darkCount})` },
                          { id: 'light', label: `Light (${lightCount})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={themeFilter === tab.id}
                          className={`theme-tone-pill ${themeFilter === tab.id ? 'is-active' : ''}`}
                          onClick={() => setThemeFilter(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="theme-options" role="radiogroup" aria-label="Color Theme">
                    {visibleThemes.map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        className={`theme-option ${theme === option.id ? 'is-selected' : ''}`}
                        onClick={() => setTheme(option.id)}
                        role="radio"
                        aria-checked={theme === option.id}
                      >
                        <div
                          className="theme-mini-ide"
                          aria-hidden="true"
                          style={{
                            backgroundColor: option.editor.background,
                            borderColor: option.editor.widgetBorder,
                          }}
                        >
                          <div
                            className="theme-mini-sidebar"
                            style={{
                              backgroundColor: option.swatches[1],
                              borderRightColor: option.editor.widgetBorder,
                            }}
                          >
                            <span style={{ backgroundColor: option.swatches[2] }} />
                            <span style={{ backgroundColor: option.editor.lineNumber }} />
                            <span style={{ backgroundColor: option.editor.lineNumber }} />
                          </div>
                          <div className="theme-mini-editor">
                            <span style={{ width: '58%', backgroundColor: `#${option.editor.keyword}` }} />
                            <span style={{ width: '82%', backgroundColor: `#${option.editor.functionColor}` }} />
                            <span style={{ width: '68%', backgroundColor: `#${option.editor.string}` }} />
                          </div>
                        </div>

                        <div className="theme-option-copy">
                          <div className="theme-option-title-row">
                            <strong>{option.name}</strong>
                            <span className="theme-tone-badge">{option.tone}</span>
                          </div>
                          <small>{option.note}</small>
                        </div>

                        {theme === option.id && <span className="theme-check">✓</span>}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Interface Zoom Scale ({Math.round((uiZoomLevel || 1) * 100)}%)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <select
                      value={String(uiZoomLevel || 1)}
                      onChange={(e) => setUiZoom(Number(e.target.value))}
                      style={{ width: '150px', height: '30px' }}
                    >
                      <option value="0.9">90% (Compact)</option>
                      <option value="1">100% (Default)</option>
                      <option value="1.1">110%</option>
                      <option value="1.15">115%</option>
                      <option value="1.2">120% (Comfortable)</option>
                      <option value="1.25">125% (Large)</option>
                    </select>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Adjust entire IDE scale (Ctrl + / Ctrl - / Ctrl 0)
                    </span>
                  </div>
                </div>

                <div className={`night-light-card ${nightLightEnabled ? 'is-enabled' : ''}`}>
                  <div className="night-light-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <SunMoon size={16} color={nightLightEnabled ? 'var(--warning)' : 'var(--text-secondary)'} />
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                          Night Light (Blue Light Filter)
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          Warm amber screen tint to reduce eye strain at night
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={nightLightEnabled}
                      className={`night-light-toggle ${nightLightEnabled ? 'is-on' : ''}`}
                      onClick={() => setNightLightEnabled(!nightLightEnabled)}
                    >
                      <span>{nightLightEnabled ? `On · ${nightLightIntensity}%` : 'Off'}</span>
                    </button>
                  </div>

                  <div className="night-light-slider-row">
                    <span style={{ fontSize: '12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                      Intensity:
                    </span>
                    <input
                      type="range"
                      aria-label="Night Light Intensity"
                      className="night-light-slider"
                      min={5}
                      max={100}
                      step={5}
                      value={nightLightIntensity}
                      disabled={!nightLightEnabled}
                      style={{ opacity: nightLightEnabled ? 1 : 0.5 }}
                      onChange={(e) => setNightLightIntensity(Number(e.target.value))}
                    />
                    <span style={{ fontSize: '12px', fontWeight: 600, minWidth: '38px', textAlign: 'right', color: nightLightEnabled ? 'var(--warning)' : 'var(--text-muted)' }}>
                      {nightLightIntensity}%
                    </span>
                  </div>

                  <div className="night-light-presets">
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginRight: '2px' }}>Presets:</span>
                    {[
                      { label: 'Soft (25%)', value: 25 },
                      { label: 'Balanced (45%)', value: 45 },
                      { label: 'Warm (70%)', value: 70 },
                      { label: 'Deep (90%)', value: 90 },
                    ].map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        className={`night-light-preset-btn ${nightLightEnabled && nightLightIntensity === preset.value ? 'is-active' : ''}`}
                        onClick={() => {
                          setNightLightEnabled(true);
                          setNightLightIntensity(preset.value);
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeCategory === 'fonts' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                      Interface Font Size ({uiFontSize}px)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={12}
                        max={22}
                        value={uiFontSize}
                        onChange={(e) => setUiFontSize(Number(e.target.value))}
                        style={{ width: '82px' }}
                      />
                      <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        Menus &amp; sidebar
                      </span>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                      Editor Font Size ({editorFontSize}px)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={10}
                        max={28}
                        value={editorFontSize}
                        onChange={(e) => setEditorFontSize(Number(e.target.value))}
                        style={{ width: '82px' }}
                      />
                      <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        Code editor lines
                      </span>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                      Editor Line Height ({editorLineHeight}px)
                    </label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={16}
                        max={36}
                        value={editorLineHeight}
                        onChange={(e) => setEditorLineHeight(Number(e.target.value))}
                        style={{ width: '82px' }}
                      />
                      <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        Row spacing
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="theme-picker-header" style={{ marginBottom: '8px' }}>
                    <div>
                      <div className="settings-section-title" style={{ marginBottom: '2px' }}>
                        Interface Font Family
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Active: <strong style={{ color: 'var(--text-primary)' }}>{activeUiFontDef.name}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="font-options" role="radiogroup" aria-label="Interface Font Family">
                    {UI_FONT_DEFINITIONS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        role="radio"
                        aria-checked={uiFontFamily === font.id}
                        className={`font-option ${uiFontFamily === font.id ? 'is-selected' : ''}`}
                        onClick={() => setUiFontFamily(font.id)}
                      >
                        <div className="font-option-head">
                          <strong>{font.name}</strong>
                          {uiFontFamily === font.id && <span className="font-option-check">✓</span>}
                        </div>
                        <div className="font-option-sample" style={{ fontFamily: font.stack }}>
                          {font.sample}
                        </div>
                        <small>{font.note}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="theme-picker-header" style={{ marginBottom: '8px' }}>
                    <div>
                      <div className="settings-section-title" style={{ marginBottom: '2px' }}>
                        Code &amp; Terminal Font Family
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Active: <strong style={{ color: 'var(--text-primary)' }}>{activeCodeFontDef.name}</strong>
                      </div>
                    </div>
                  </div>
                  <div className="font-options" role="radiogroup" aria-label="Code Font Family">
                    {CODE_FONT_DEFINITIONS.map((font) => (
                      <button
                        key={font.id}
                        type="button"
                        role="radio"
                        aria-checked={codeFontFamily === font.id}
                        className={`font-option ${codeFontFamily === font.id ? 'is-selected' : ''}`}
                        onClick={() => setCodeFontFamily(font.id)}
                      >
                        <div className="font-option-head">
                          <strong>{font.name}</strong>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            {font.ligatures && <span className="theme-tone-badge">Ligatures</span>}
                            {codeFontFamily === font.id && <span className="font-option-check">✓</span>}
                          </div>
                        </div>
                        <div className="font-option-sample is-code" style={{ fontFamily: font.stack }}>
                          {font.sample}
                        </div>
                        <small>{font.note}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resetFontSizes}
                  style={{ alignSelf: 'flex-start', color: 'var(--accent-primary)', fontSize: '13px', fontWeight: 500, padding: '4px 0', cursor: 'pointer' }}
                >
                  Reset scale, font families &amp; sizes to defaults
                </button>
              </div>
            )}

            {activeCategory === 'editor' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Code size={15} color="var(--accent-primary)" />
                      <span>Firmware C / C++ Formatting &amp; Whitespace</span>
                    </div>
                    <span className="settings-badge">
                      {insertSpaces ? `Spaces · ${tabSize}` : `Tabs · ${tabSize}`}
                    </span>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-tab-size">
                        Tab Size
                      </label>
                      <select
                        id="setting-tab-size"
                        value={String(tabSize)}
                        onChange={(e) => setTabSize(Number(e.target.value))}
                      >
                        <option value="2">2 spaces (Arduino standard)</option>
                        <option value="4">4 spaces (MISRA / ESP-IDF / C++)</option>
                        <option value="8">8 columns (Makefile / Kernel)</option>
                      </select>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-indent-mode">
                        Indentation Character
                      </label>
                      <select
                        id="setting-indent-mode"
                        value={insertSpaces ? 'spaces' : 'tabs'}
                        onChange={(e) => setInsertSpaces(e.target.value === 'spaces')}
                      >
                        <option value="spaces">Spaces (Insert spaces)</option>
                        <option value="tabs">Hard Tabs (\t)</option>
                      </select>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-whitespace">
                        Render Whitespace
                      </label>
                      <select
                        id="setting-whitespace"
                        value={renderWhitespace}
                        onChange={(e) => setRenderWhitespace(e.target.value as RenderWhitespaceMode)}
                      >
                        <option value="selection">Selection only</option>
                        <option value="boundary">Boundary whitespace</option>
                        <option value="all">All whitespace markers</option>
                        <option value="none">None (hidden)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Code size={15} color="var(--accent-primary)" />
                      <span>Navigation &amp; Visual Code Guides</span>
                    </div>
                  </div>

                  <div className="settings-toggle-list">
                    <label className="settings-toggle-row" htmlFor="setting-sticky-scroll">
                      <span className="settings-toggle-copy">
                        <strong>Sticky Scope Headers</strong>
                        <small>Pin current C/C++ function, ISR handler, or class signature at top while scrolling.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-sticky-scroll"
                        checked={stickyScroll}
                        onChange={(e) => setStickyScroll(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-bracket-guides">
                      <span className="settings-toggle-copy">
                        <strong>Bracket Pair Colorization &amp; Guides</strong>
                        <small>Color nested register masks, structs, and switch/case braces cleanly.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-bracket-guides"
                        checked={bracketGuides}
                        onChange={(e) => setBracketGuides(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="minimap">
                      <span className="settings-toggle-copy">
                        <strong>Display Code Minimap</strong>
                        <small>Show right-edge structural overview for large driver files.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="minimap"
                        checked={minimap}
                        onChange={(e) => setMinimap(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="lineNumbers">
                      <span className="settings-toggle-copy">
                        <strong>Show Line Numbers</strong>
                        <small>Display line numbers alongside debug breakpoint gutter.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="lineNumbers"
                        checked={lineNumbers}
                        onChange={(e) => setLineNumbers(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="wordWrap">
                      <span className="settings-toggle-copy">
                        <strong>Word Wrap Long Lines</strong>
                        <small>Wrap long preprocessor defines, AT payload strings, or platformio.ini flags.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="wordWrap"
                        checked={wordWrap}
                        onChange={(e) => setWordWrap(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <HardDrive size={15} color="var(--accent-primary)" />
                      <span>Auto-Save &amp; File Save Hygiene</span>
                    </div>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-autosave-delay">
                        Auto-Save Delay
                      </label>
                      <select
                        id="setting-autosave-delay"
                        value={String(autoSaveDelayMs)}
                        disabled={!autoSave}
                        onChange={(e) => setAutoSaveDelayMs(Number(e.target.value))}
                      >
                        <option value="500">500 ms (Immediate)</option>
                        <option value="1200">1200 ms (Balanced)</option>
                        <option value="2500">2500 ms</option>
                        <option value="5000">5000 ms (Low disk writes)</option>
                      </select>
                    </div>
                  </div>

                  <div className="settings-toggle-list">
                    <label className="settings-toggle-row" htmlFor="autoSave">
                      <span className="settings-toggle-copy">
                        <strong>Auto Save Modified Sketches</strong>
                        <small>Flush edits automatically to disk after the configured idle delay.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="autoSave"
                        checked={autoSave}
                        onChange={(e) => setAutoSave(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-trim-ws">
                      <span className="settings-toggle-copy">
                        <strong>Trim Trailing Whitespace on Manual Save</strong>
                        <small>Keep firmware Git diffs clean on Ctrl+S and Save All without disrupting typing.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-trim-ws"
                        checked={trimTrailingWhitespace}
                        onChange={(e) => setTrimTrailingWhitespace(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-final-newline">
                      <span className="settings-toggle-copy">
                        <strong>Insert Final Newline on Save</strong>
                        <small>Avoid GCC &quot;-Wnewline-eof&quot; compiler warnings in C/C++ headers and sources.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-final-newline"
                        checked={insertFinalNewline}
                        onChange={(e) => setInsertFinalNewline(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeCategory === 'build' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Cpu size={15} color="var(--accent-primary)" />
                      <span>Build &amp; Firmware Flashing Workflow</span>
                    </div>
                    <span className="settings-badge">
                      Active Env: {boardConfig.environment}
                    </span>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-upload-speed">
                        Default Flash Upload Speed
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <select
                          id="setting-upload-speed"
                          value={String(defaultUploadSpeed)}
                          onChange={(e) => setDefaultUploadSpeed(Number(e.target.value))}
                          style={{ flex: 1, minWidth: '140px' }}
                        >
                          {UPLOAD_SPEED_OPTIONS.map((spd) => (
                            <option key={spd} value={spd}>
                              {spd} baud {spd === 921600 ? '(Fast ESP32)' : spd === 115200 ? '(Safe UART)' : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="settings-inline-btn"
                          onClick={() => {
                            setBoardConfig({ uploadSpeed: defaultUploadSpeed });
                            notificationService.success(
                              `Applied ${defaultUploadSpeed} baud upload speed to ${boardConfig.environment}`
                            );
                          }}
                        >
                          Apply to Board
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="settings-toggle-list">
                    <label className="settings-toggle-row" htmlFor="setting-save-before-build">
                      <span className="settings-toggle-copy">
                        <strong>Save All Dirty Files Before Build &amp; Upload</strong>
                        <small>Automatically flush pending header and source edits before invoking the toolchain.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-save-before-build"
                        checked={saveBeforeBuild}
                        onChange={(e) => setSaveBeforeBuild(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-auto-reconnect-serial">
                      <span className="settings-toggle-copy">
                        <strong>Auto-Release &amp; Reconnect Serial Monitor During Flash</strong>
                        <small>Disconnects the active COM port so flashing succeeds cleanly, then reconnects right after upload to catch boot logs.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-auto-reconnect-serial"
                        checked={autoReconnectSerialAfterUpload}
                        onChange={(e) => setAutoReconnectSerialAfterUpload(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-auto-open-build">
                      <span className="settings-toggle-copy">
                        <strong>Focus Build Monitor on Build / Upload</strong>
                        <small>Switch bottom dock to Build Monitor when compiling; disable to keep Serial Monitor or Terminal visible.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-auto-open-build"
                        checked={autoOpenBuildMonitor}
                        onChange={(e) => setAutoOpenBuildMonitor(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-build-auto-scroll">
                      <span className="settings-toggle-copy">
                        <strong>Auto-Scroll Build Output by Default</strong>
                        <small>Automatically follow compiler &amp; flasher logs to the latest line when builds run.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-build-auto-scroll"
                        checked={buildAutoScrollDefault}
                        onChange={(e) => setBuildAutoScrollDefault(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <HardDrive size={15} color="var(--warning)" />
                      <span>SRAM &amp; Flash Utilization Alerts</span>
                    </div>
                    <span className="settings-card-subtitle">Highlighted in Build Monitor after link</span>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-ram-warn">
                        RAM Warning Threshold ({ramWarningThreshold}%)
                      </label>
                      <input
                        id="setting-ram-warn"
                        type="range"
                        min={50}
                        max={95}
                        step={5}
                        value={ramWarningThreshold}
                        onChange={(e) => setRamWarningThreshold(Number(e.target.value))}
                        style={{ accentColor: 'var(--warning)', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Warn before static globals starve FreeRTOS stacks &amp; heap.
                      </span>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-flash-warn">
                        Flash Warning Threshold ({flashWarningThreshold}%)
                      </label>
                      <input
                        id="setting-flash-warn"
                        type="range"
                        min={50}
                        max={98}
                        step={5}
                        value={flashWarningThreshold}
                        onChange={(e) => setFlashWarningThreshold(Number(e.target.value))}
                        style={{ accentColor: 'var(--warning)', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Alert when firmware approaches OTA / partition table limit.
                      </span>
                    </div>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Bug size={15} color="var(--accent-primary)" />
                      <span>Hardware &amp; Simulator Debugger Defaults</span>
                    </div>
                  </div>

                  <div className="settings-toggle-list">
                    <label className="settings-toggle-row" htmlFor="setting-debug-stop-entry">
                      <span className="settings-toggle-copy">
                        <strong>Stop on Entry (setup() / main())</strong>
                        <small>Automatically halt execution at entry point when starting a debug session.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-debug-stop-entry"
                        checked={stopOnEntry}
                        onChange={(e) => setStopOnEntry(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-debug-forward-uart">
                      <span className="settings-toggle-copy">
                        <strong>Forward Debug UART Output to Serial Monitor</strong>
                        <small>Mirror firmware simulator telemetry lines into the Serial Monitor stream.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-debug-forward-uart"
                        checked={forwardSerialToMonitor}
                        onChange={(e) => setForwardSerialToMonitor(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeCategory === 'serial' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Radio size={15} color="var(--accent-primary)" />
                      <span>UART Port Defaults</span>
                    </div>
                    <span className="settings-card-subtitle">Applied automatically when port is idle</span>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-baud-rate">
                        Default Baud Rate
                      </label>
                      <select
                        id="setting-baud-rate"
                        value={String(defaultBaudRate)}
                        onChange={(e) => {
                          const nextBaud = Number(e.target.value);
                          setDefaultBaudRate(nextBaud);
                          const device = useDeviceStore.getState();
                          if (!device.connection.isConnected) {
                            device.setBaudRate(nextBaud);
                          }
                        }}
                      >
                        {SERIAL_BAUD_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-line-ending">
                        Default TX Line Ending
                      </label>
                      <select
                        id="setting-line-ending"
                        value={defaultLineEnding}
                        onChange={(e) => {
                          const nextEnding = e.target.value as LineEnding;
                          setDefaultLineEnding(nextEnding);
                          const device = useDeviceStore.getState();
                          if (!device.connection.isConnected) {
                            device.setLineEnding(nextEnding);
                          }
                        }}
                      >
                        <option value="both">Both NL &amp; CR (\r\n)</option>
                        <option value="nl">Newline only (\n)</option>
                        <option value="cr">Carriage Return (\r)</option>
                        <option value="none">No line ending (Raw)</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Radio size={15} color="var(--accent-primary)" />
                      <span>Protocol Diagnostics, Timing &amp; Plotter Buffers</span>
                    </div>
                  </div>

                  <div className="settings-grid">
                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-ts-format">
                        Timestamp Format
                      </label>
                      <select
                        id="setting-ts-format"
                        value={serialTimestampFormat}
                        disabled={!serialShowTimestamps}
                        onChange={(e) => setSerialTimestampFormat(e.target.value as SerialTimestampFormat)}
                      >
                        <option value="time-ms">Wall Clock (HH:MM:SS.mmm)</option>
                        <option value="time">Compact (HH:MM:SS)</option>
                        <option value="delta">Packet Timing Delta (+Δms)</option>
                      </select>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-serial-buffer">
                        Serial Log Scrollback Limit
                      </label>
                      <select
                        id="setting-serial-buffer"
                        value={String(serialBufferSize)}
                        onChange={(e) => setSerialBufferSize(Number(e.target.value))}
                      >
                        <option value="200">200 lines (Light)</option>
                        <option value="500">500 lines (Default)</option>
                        <option value="1000">1,000 lines</option>
                        <option value="2500">2,500 lines (Boot traces)</option>
                        <option value="5000">5,000 lines (Extended capture)</option>
                      </select>
                    </div>

                    <div className="settings-field">
                      <label className="settings-field-label" htmlFor="setting-plotter-samples">
                        Serial Plotter History Window
                      </label>
                      <select
                        id="setting-plotter-samples"
                        value={String(plotterMaxSamples)}
                        onChange={(e) => setPlotterMaxSamples(Number(e.target.value))}
                      >
                        <option value="100">100 samples</option>
                        <option value="200">200 samples (Default)</option>
                        <option value="500">500 samples</option>
                        <option value="1000">1,000 samples (Long waveform)</option>
                      </select>
                    </div>
                  </div>

                  <div className="settings-toggle-list">
                    <label className="settings-toggle-row" htmlFor="setting-serial-auto-scroll">
                      <span className="settings-toggle-copy">
                        <strong>Auto-Scroll Serial Output by Default</strong>
                        <small>Keep incoming UART logs pinned to the bottom until you manually scroll up to inspect earlier lines.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-serial-auto-scroll"
                        checked={serialAutoScrollDefault}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          setSerialAutoScrollDefault(enabled);
                          useDeviceStore.getState().setAutoScroll(enabled);
                        }}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-serial-timestamps">
                      <span className="settings-toggle-copy">
                        <strong>Show Timestamps in Serial Monitor</strong>
                        <small>Prefix incoming/outgoing frames using the selected clock or delta format.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-serial-timestamps"
                        checked={serialShowTimestamps}
                        onChange={(e) => setSerialShowTimestamps(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-serial-echo">
                      <span className="settings-toggle-copy">
                        <strong>Echo Sent (TX) Commands</strong>
                        <small>Log transmitted commands with &gt;&gt; markers alongside firmware responses.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-serial-echo"
                        checked={serialLocalEcho}
                        onChange={(e) => setSerialLocalEcho(e.target.checked)}
                      />
                    </label>

                    <label className="settings-toggle-row" htmlFor="setting-serial-hex">
                      <span className="settings-toggle-copy">
                        <strong>Enable Hexadecimal Byte Overlay (HEX View)</strong>
                        <small>Display raw UTF-8/UART hex bytes beside decoded serial lines for binary frame debugging.</small>
                      </span>
                      <input
                        type="checkbox"
                        id="setting-serial-hex"
                        checked={serialHexView}
                        onChange={(e) => setSerialHexView(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>

                <div className="settings-card">
                  <div className="settings-card-header">
                    <div className="settings-card-title">
                      <Radio size={15} color="var(--accent-primary)" />
                      <span>Custom Serial Quick Actions</span>
                    </div>
                    <button
                      type="button"
                      className="settings-inline-btn"
                      onClick={() => setSerialQuickCommands(DEFAULT_SERIAL_QUICK_COMMANDS)}
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <div className="settings-field">
                    <label className="settings-field-label" htmlFor="setting-quick-cmds">
                      Comma-Separated Quick Send Commands (up to 14 shown in Serial Monitor)
                    </label>
                    <input
                      id="setting-quick-cmds"
                      type="text"
                      value={serialQuickCommands}
                      onChange={(e) => setSerialQuickCommands(e.target.value)}
                      placeholder="status, AT+GMR, i2c_scan, heap, reboot"
                      style={{ fontFamily: 'var(--font-code)', fontSize: '12px' }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="settings-footer-bar">
          <div className="settings-footer-actions">
            <input
              ref={importInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportProfile}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              className="settings-inline-btn"
              onClick={handleExportProfile}
              title="Export current IDE preferences to JSON file"
            >
              <Download size={12.5} />
              <span>Export Profile</span>
            </button>
            <button
              type="button"
              className="settings-inline-btn"
              onClick={() => importInputRef.current?.click()}
              title="Import IDE preferences from JSON file"
            >
              <Upload size={12.5} />
              <span>Import Profile</span>
            </button>
            <button
              type="button"
              className="settings-inline-btn"
              onClick={handleResetEmbedded}
              title="Reset editor, build, and serial settings to embedded defaults"
            >
              <RotateCcw size={12.5} />
              <span>Reset Embedded Defaults</span>
            </button>
          </div>

          <Button variant="primary" onClick={() => setSettingsModalOpen(false)}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
