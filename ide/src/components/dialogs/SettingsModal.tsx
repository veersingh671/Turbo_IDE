import React, { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { Settings, X, Palette, Code, Radio, Github, Cloud } from 'lucide-react';
import { Button } from '../common/Button';
import { THEME_DEFINITIONS } from '../../themes/themeRegistry';

export const SettingsModal: React.FC = () => {
  const { settingsModalOpen, setSettingsModalOpen } = useAppStore();
  const {
    theme,
    setTheme,
    uiFontSize,
    setUiFontSize,
    uiZoomLevel,
    setUiZoom,
    editorFontSize,
    setEditorFontSize,
    minimap,
    setMinimap,
    lineNumbers,
    setLineNumbers,
    wordWrap,
    setWordWrap,
    autoSave,
    setAutoSave,
    defaultBaudRate,
    setDefaultBaudRate,
    resetFontSizes,
  } = useSettingsStore();

  const [activeCategory, setActiveCategory] = useState<'appearance' | 'editor' | 'serial'>('appearance');

  if (!settingsModalOpen) return null;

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
          <button onClick={() => setSettingsModalOpen(false)} style={{ color: 'var(--text-muted)' }}>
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
            <button
              onClick={() => setActiveCategory('appearance')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: 'var(--radius-small)',
                backgroundColor: activeCategory === 'appearance' ? 'var(--bg-hover)' : 'transparent',
                color: activeCategory === 'appearance' ? 'var(--accent-primary)' : 'var(--text-primary)',
                fontSize: '12px',
                textAlign: 'left',
              }}
            >
              <Palette size={14} />
              <span>Appearance</span>
            </button>

            <button
              onClick={() => setActiveCategory('editor')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: 'var(--radius-small)',
                backgroundColor: activeCategory === 'editor' ? 'var(--bg-hover)' : 'transparent',
                color: activeCategory === 'editor' ? 'var(--accent-primary)' : 'var(--text-primary)',
                fontSize: '12px',
                textAlign: 'left',
              }}
            >
              <Code size={14} />
              <span>Editor</span>
            </button>

            <button
              onClick={() => setActiveCategory('serial')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 10px',
                borderRadius: 'var(--radius-small)',
                backgroundColor: activeCategory === 'serial' ? 'var(--bg-hover)' : 'transparent',
                color: activeCategory === 'serial' ? 'var(--accent-primary)' : 'var(--text-primary)',
                fontSize: '12px',
                textAlign: 'left',
              }}
            >
              <Radio size={14} />
              <span>Serial Monitor</span>
            </button>
          </div>

          {/* Settings Fields */}
          <div className="settings-content" style={{ flex: 1, minWidth: 0, minHeight: 0, padding: '16px', overflowY: 'auto' }}>
            {activeCategory === 'appearance' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <div className="settings-section-title">Color Theme</div>
                  <div className="theme-options" role="radiogroup" aria-label="Color Theme">
                    {THEME_DEFINITIONS.map((option) => (
                      <button
                        key={option.id}
                        className={`theme-option ${theme === option.id ? 'is-selected' : ''}`}
                        onClick={() => setTheme(option.id)}
                        role="radio"
                        aria-checked={theme === option.id}
                      >
                        <span className="theme-preview" aria-hidden="true">
                          {option.swatches.map((color) => <span key={color} style={{ backgroundColor: color }} />)}
                        </span>
                        <span className="theme-option-copy">
                          <strong>{option.name}</strong>
                          <small>{option.note}</small>
                        </span>
                        <span className="theme-check">{theme === option.id ? '✓' : ''}</span>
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

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Interface Font Size ({uiFontSize}px)
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <input
                      type="number"
                      min={12}
                      max={22}
                      value={uiFontSize}
                      onChange={(e) => setUiFontSize(Number(e.target.value))}
                      style={{ width: '90px' }}
                    />
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Base font size for menus and tree items
                    </span>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Interface Font
                  </label>
                  <input type="text" readOnly value="Segoe UI Variable Text, Segoe UI" style={{ width: 'min(260px, 100%)', opacity: 0.85 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                    Code Font
                  </label>
                  <input type="text" readOnly value="Cascadia Code, Cascadia Mono, Consolas" style={{ width: 'min(260px, 100%)', opacity: 0.85 }} />
                </div>
                <button
                  type="button"
                  onClick={resetFontSizes}
                  style={{ alignSelf: 'flex-start', color: 'var(--accent-primary)', fontSize: '13px', fontWeight: 500, padding: '4px 0', cursor: 'pointer' }}
                >
                  Reset scale to 100% & font size to default (14px)
                </button>
              </div>
            )}

            {activeCategory === 'editor' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                    Editor Font Size (px)
                  </label>
                  <input
                    type="number"
                    value={editorFontSize}
                    onChange={(e) => setEditorFontSize(Number(e.target.value))}
                    style={{ width: '120px' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="minimap"
                    checked={minimap}
                    onChange={(e) => setMinimap(e.target.checked)}
                  />
                  <label htmlFor="minimap" style={{ fontSize: '12px' }}>
                    Display Code Minimap
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="lineNumbers"
                    checked={lineNumbers}
                    onChange={(e) => setLineNumbers(e.target.checked)}
                  />
                  <label htmlFor="lineNumbers" style={{ fontSize: '12px' }}>
                    Show Line Numbers
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="wordWrap"
                    checked={wordWrap}
                    onChange={(e) => setWordWrap(e.target.checked)}
                  />
                  <label htmlFor="wordWrap" style={{ fontSize: '12px' }}>
                    Word Wrap Long Lines
                  </label>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input
                    type="checkbox"
                    id="autoSave"
                    checked={autoSave}
                    onChange={(e) => setAutoSave(e.target.checked)}
                  />
                  <label htmlFor="autoSave" style={{ fontSize: '12px' }}>
                    Auto Save modified sketches
                  </label>
                </div>
              </div>
            )}

            {activeCategory === 'serial' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                    Default Baud Rate
                  </label>
                  <select
                    value={String(defaultBaudRate)}
                    onChange={(e) => {
                      const nextBaud = Number(e.target.value);
                      setDefaultBaudRate(nextBaud);
                      const device = useDeviceStore.getState();
                      if (!device.connection.isConnected) {
                        device.setBaudRate(nextBaud);
                      }
                    }}
                    style={{ width: '180px' }}
                  >
                    <option value="9600">9600</option>
                    <option value="57600">57600</option>
                    <option value="115200">115200</option>
                    <option value="230400">230400</option>
                    <option value="460800">460800</option>
                    <option value="921600">921600</option>
                  </select>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  Hardware settings persist automatically to local storage and sync with device state.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '10px 16px',
            borderTop: '1px solid var(--border-primary)',
            flexShrink: 0,
          }}
        >
          <Button variant="primary" onClick={() => setSettingsModalOpen(false)}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
};
