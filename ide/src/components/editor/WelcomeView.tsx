import React from 'react';
import {
  Activity,
  Blocks,
  Bug,
  CircuitBoard,
  Command,
  Cpu,
  FileCode2,
  FilePlus2,
  FolderOpen,
  GitBranch,
  Library,
  Radio,
  Rocket,
  Search,
  Terminal,
  Upload,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { usePanelStore } from '../../stores/panelStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useGitStore } from '../../stores/gitStore';
import { notificationService } from '../../services/notificationService';
import { TurboIdeLogo } from '../common/BrandLogo';

export const WelcomeView: React.FC = () => {
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);
  const setInoConverterModalOpen = useAppStore((s) => s.setInoConverterModalOpen);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const setSidebarVisible = useAppStore((s) => s.setSidebarVisible);
  const setBottomPanelVisible = useAppStore((s) => s.setBottomPanelVisible);

  const openProjectFolder = useProjectStore((s) => s.openProjectFolder);
  const boardConfig = useProjectStore((s) => s.boardConfig);
  const buildStatus = useProjectStore((s) => s.buildProgress.status);
  const startBuild = useProjectStore((s) => s.startBuild);
  const startUpload = useProjectStore((s) => s.startUpload);

  const createNewFileTab = useEditorStore((s) => s.createNewFileTab);
  const problems = useEditorStore((s) => s.problems);
  const setActiveTab = usePanelStore((s) => s.setActiveTab);
  const connection = useDeviceStore((s) => s.connection);
  const branch = useGitStore((s) => s.branch);

  const errorCount = problems.filter((p) => p.severity === 'error').length;

  return (
    <div className="welcome-screen">
      <div className="welcome-hero">
        <div className="welcome-mark">
          <TurboIdeLogo size={52} />
        </div>
        <div className="welcome-kicker">TURBO IDE · HARDWARE COMMAND DECK</div>
        <h2 className="welcome-title">Build. Flash. Observe.</h2>
        <p className="welcome-subtitle">
          Every embedded workflow—code, compile, flash, serial telemetry, and RTOS inspection—organized in one click.
        </p>

        <div className="welcome-actions">
          <button
            type="button"
            onClick={() => setNewProjectModalOpen(true)}
            className="welcome-primary-action"
          >
            <Rocket size={15} />
            New Project
          </button>
          <button
            type="button"
            onClick={() => void openProjectFolder()}
            className="welcome-secondary-action"
          >
            <FolderOpen size={15} />
            Open Folder
          </button>
          <button
            type="button"
            onClick={() => setInoConverterModalOpen(true)}
            className="welcome-secondary-action"
          >
            <FileCode2 size={15} />
            Import .ino
          </button>
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="welcome-secondary-action"
          >
            <Command size={15} />
            Commands
          </button>
        </div>

        <div className="welcome-cli-strip" aria-label="Turbo CLI Quick Commands">
          <Terminal size={12.5} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
          <span className="welcome-cli-label">CLI:</span>
          {['turbo .', 'turbo build', 'turbo ports', 'turbo upload'].map((cmd) => (
            <button
              key={cmd}
              type="button"
              className="welcome-cli-chip"
              title={`Copy "${cmd}" & open Terminal`}
              onClick={() => {
                navigator.clipboard?.writeText(cmd).catch(() => {});
                setActiveTab('terminal');
                setBottomPanelVisible(true);
                notificationService.info(`Copied "${cmd}" — paste or run inside Terminal`);
              }}
            >
              <code>{cmd}</code>
            </button>
          ))}
        </div>
      </div>

      {/* Live Hardware Telemetry Strip */}
      <div className="welcome-telemetry-row">
        <button
          type="button"
          className="welcome-stat-tile"
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
        >
          <span className="welcome-stat-label">TARGET MCU</span>
          <strong className="welcome-stat-value">{boardConfig.board}</strong>
          <span className="welcome-stat-sub">env: {boardConfig.environment}</span>
        </button>

        <button
          type="button"
          className="welcome-stat-tile"
          onClick={() => {
            setActiveTab('serial');
            setBottomPanelVisible(true);
          }}
        >
          <span className="welcome-stat-label">SERIAL LINK</span>
          <strong className="welcome-stat-value">
            <span className={`welcome-live-dot ${connection.isConnected ? 'is-live' : ''}`} />
            {connection.port || 'No Port'}
          </strong>
          <span className="welcome-stat-sub">
            {connection.isConnected ? `${connection.baudRate} bps active` : 'Click to connect'}
          </span>
        </button>

        <button
          type="button"
          className="welcome-stat-tile"
          onClick={() => {
            setActiveTab(errorCount > 0 ? 'problems' : 'build');
            setBottomPanelVisible(true);
          }}
        >
          <span className="welcome-stat-label">DIAGNOSTICS</span>
          <strong className="welcome-stat-value">
            {errorCount > 0 ? `${errorCount} Build Error${errorCount > 1 ? 's' : ''}` : buildStatus.toUpperCase()}
          </strong>
          <span className="welcome-stat-sub">branch: {branch}</span>
        </button>
      </div>

      {/* 3-Pillar Structured Feature Hub */}
      <div className="welcome-pillars">
        <div className="welcome-pillar-card">
          <div className="welcome-pillar-head">
            <span className="welcome-pillar-dot is-mint" />
            <span>01 · Code &amp; Workspace</span>
          </div>
          <div className="welcome-pillar-actions">
            <button type="button" className="welcome-action-row" onClick={() => void createNewFileTab()}>
              <FilePlus2 size={14} />
              <span>New C++ Source File</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('search');
                setSidebarVisible(true);
              }}
            >
              <Search size={14} />
              <span>Search Across Project</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('git');
                setSidebarVisible(true);
              }}
            >
              <GitBranch size={14} />
              <span>Source Control &amp; Git</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('extensions');
                setSidebarVisible(true);
              }}
            >
              <Blocks size={14} />
              <span>Extensions &amp; Addons</span>
            </button>
          </div>
        </div>

        <div className="welcome-pillar-card">
          <div className="welcome-pillar-head">
            <span className="welcome-pillar-dot is-amber" />
            <span>02 · Build &amp; Flash</span>
          </div>
          <div className="welcome-pillar-actions">
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startBuild();
              }}
            >
              <Wrench size={14} />
              <span>Verify / Compile Firmware</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startUpload();
              }}
            >
              <Upload size={14} />
              <span>Flash Firmware to Board</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('boards');
                setSidebarVisible(true);
              }}
            >
              <CircuitBoard size={14} />
              <span>Board &amp; Port Manager</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('debug');
                setSidebarVisible(true);
              }}
            >
              <Bug size={14} />
              <span>Hardware GDB Debugger</span>
            </button>
          </div>
        </div>

        <div className="welcome-pillar-card">
          <div className="welcome-pillar-head">
            <span className="welcome-pillar-dot is-violet" />
            <span>03 · Live Lab &amp; OS</span>
          </div>
          <div className="welcome-pillar-actions">
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveTab('serial');
                setBottomPanelVisible(true);
              }}
            >
              <Radio size={14} />
              <span>Serial Monitor Console</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveTab('plotter');
                setBottomPanelVisible(true);
              }}
            >
              <Activity size={14} />
              <span>Real-Time Serial Plotter</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('libraries');
                setSidebarVisible(true);
              }}
            >
              <Library size={14} />
              <span>Library Package Manager</span>
            </button>
            <button
              type="button"
              className="welcome-action-row"
              onClick={() => {
                setActiveView('rtos');
                setSidebarVisible(true);
              }}
            >
              <Cpu size={14} />
              <span>FreeRTOS Dual-Core Studio</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
