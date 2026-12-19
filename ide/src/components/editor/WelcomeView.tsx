import React from 'react';
import {
  Command,
  Cpu,
  FileCode2,
  FilePlus2,
  FolderOpen,
  Radio,
  Rocket,
  SlidersHorizontal,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { usePanelStore } from '../../stores/panelStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { TurboIdeLogo } from '../common/BrandLogo';

export const WelcomeView: React.FC = () => {
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const setInoConverterModalOpen = useAppStore((s) => s.setInoConverterModalOpen);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setSettingsModalOpen = useAppStore((s) => s.setSettingsModalOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setSidebarVisible = useAppStore((s) => s.setSidebarVisible);
  const setBottomPanelVisible = useAppStore((s) => s.setBottomPanelVisible);

  const openProjectFolder = useProjectStore((s) => s.openProjectFolder);
  const boardConfig = useProjectStore((s) => s.boardConfig);
  const createNewFileTab = useEditorStore((s) => s.createNewFileTab);
  const setActiveTab = usePanelStore((s) => s.setActiveTab);
  const connection = useDeviceStore((s) => s.connection);

  return (
    <div className="welcome-screen">
      <div className="welcome-ambient-glow is-primary" aria-hidden="true" />
      <div className="welcome-ambient-glow is-secondary" aria-hidden="true" />

      <div className="welcome-content">
        {/* Hero */}
        <header className="welcome-hero">
          <div className="welcome-mark">
            <span className="welcome-mark-pulse" aria-hidden="true" />
            <TurboIdeLogo size={54} />
          </div>

          <div className="welcome-title-row">
            <h1 className="welcome-title">Turbo IDE</h1>
            <span className="welcome-version-pill">v1.2.0</span>
          </div>
          <p className="welcome-subtitle">Embedded Development Workspace</p>
        </header>

        {/* Primary 2x2 Quick Start Grid */}
        <section className="welcome-action-grid" aria-label="Workspace Actions">
          <button
            type="button"
            className="welcome-card is-primary"
            onClick={() => setNewProjectModalOpen(true)}
          >
            <span className="welcome-card-icon">
              <Rocket size={18} />
            </span>
            <span className="welcome-card-text">
              <strong>New Project</strong>
              <small>Create firmware workspace</small>
            </span>
          </button>

          <button
            type="button"
            className="welcome-card"
            onClick={() => void openProjectFolder()}
          >
            <span className="welcome-card-icon">
              <FolderOpen size={18} />
            </span>
            <span className="welcome-card-text">
              <strong>Open Folder</strong>
              <small>Browse existing project</small>
            </span>
            <kbd className="welcome-card-kbd">Ctrl+O</kbd>
          </button>

          <button
            type="button"
            className="welcome-card"
            onClick={() => setInoConverterModalOpen(true)}
          >
            <span className="welcome-card-icon">
              <FileCode2 size={18} />
            </span>
            <span className="welcome-card-text">
              <strong>Import .ino Sketch</strong>
              <small>Convert Arduino sketch</small>
            </span>
          </button>

          <button
            type="button"
            className="welcome-card"
            onClick={() => void createNewFileTab()}
          >
            <span className="welcome-card-icon">
              <FilePlus2 size={18} />
            </span>
            <span className="welcome-card-text">
              <strong>New File</strong>
              <small>Open C/C++ scratch tab</small>
            </span>
            <kbd className="welcome-card-kbd">Ctrl+N</kbd>
          </button>
        </section>

        {/* Minimal Live Hardware & Shortcuts Bar */}
        <footer className="welcome-footer-strip" aria-label="Quick Hardware Controls">
          <button
            type="button"
            className="welcome-pill-btn"
            onClick={() => {
              setActiveView('boards');
              setSidebarVisible(true);
            }}
            title="Select Target Board"
          >
            <Cpu size={13} />
            <span>{boardConfig.board || 'No board selected'}</span>
          </button>

          <button
            type="button"
            className="welcome-pill-btn"
            onClick={() => {
              setActiveTab('serial');
              setBottomPanelVisible(true);
            }}
            title="Open Serial Monitor"
          >
            <span className={`welcome-live-dot ${connection.isConnected ? 'is-live' : ''}`} />
            <Radio size={13} />
            <span>{connection.port || 'Serial Monitor'}</span>
          </button>

          <button
            type="button"
            className="welcome-pill-btn"
            onClick={() => setCommandPaletteOpen(true)}
            title="Open Command Palette (Ctrl+Shift+P)"
          >
            <Command size={13} />
            <span>Commands</span>
          </button>

          <button
            type="button"
            className="welcome-pill-btn"
            onClick={() => setSettingsModalOpen(true)}
            title="Open Settings (Ctrl+,)"
          >
            <SlidersHorizontal size={13} />
            <span>Settings</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
