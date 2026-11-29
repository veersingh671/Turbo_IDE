import React, { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { Settings, X, Palette, Code, Radio, Github, Cloud } from 'lucide-react';
import { Button } from '../common/Button';

export const SettingsModal: React.FC = () => {
  const { settingsModalOpen, setSettingsModalOpen } = useAppStore();
  const {
    theme,
    setTheme,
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
  } = useSettingsStore();

  const [activeCategory, setActiveCategory] = useState<'appearance' | 'editor' | 'serial'>('appearance');

  const themes = [
    { id: 'dark' as const, name: 'Dark Modern', note: 'Deep blue surfaces', swatches: ['#11151b', '#0d1117', '#36a3ff'] },
    { id: 'light' as const, name: 'Light Modern', note: 'Bright workspace', swatches: ['#ffffff', '#f3f3f3', '#007acc'] },
    { id: 'darcula' as const, name: 'Darcula', note: 'Classic IDE contrast', swatches: ['#242424', '#313131', '#0c7d9d'] },
    { id: 'midnight' as const, name: 'Midnight', note: 'Low-light navy', swatches: ['#0b1020', '#111936', '#8b9cff'] },
    { id: 'nord' as const, name: 'Nord', note: 'Cool blue-gray', swatches: ['#2e3440', '#3b4252', '#88c0d0'] },
    { id: 'monokai' as const, name: 'Monokai', note: 'High-contrast color', swatches: ['#272822', '#1e1f1c', '#a6e22e'] },
  ];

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
          <div className="settings-content" style={{ flex: 1, padding: '16px', overflowY: 'auto' }}>
            {activeCategory === 'appearance' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <div className="settings-section-title">Color Theme</div>
                  <div className="theme-options" role="radiogroup" aria-label="Color Theme">
                    {themes.map((option) => (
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
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                    Interface Font
                  </label>
                  <input type="text" readOnly value="Segoe UI" style={{ width: '220px', opacity: 0.8 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                    Code Font
                  </label>
                  <input type="text" readOnly value="Consolas, Courier New" style={{ width: '220px', opacity: 0.8 }} />
                </div>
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
                  <select defaultValue="115200" style={{ width: '180px' }}>
                    <option value="9600">9600</option>
                    <option value="115200">115200</option>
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
