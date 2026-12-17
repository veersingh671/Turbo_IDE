import React, { useEffect, useRef, useState } from 'react';
import {
  Bug,
  PanelBottom,
  PanelRight,
  Sidebar as SidebarIcon,
  Minus,
  Square,
  X,
  Search,
  Check,
  Upload,
  Loader2,
  Radio,
  Activity,
  Terminal,
  Palette,
  Cpu,
} from 'lucide-react';
import { DropdownMenu, MenuItemConfig } from '../menus/DropdownMenu';
import { TurboIdeLogo } from '../common/BrandLogo';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { usePanelStore } from '../../stores/panelStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useGitStore } from '../../stores/gitStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useDebugStore } from '../../stores/debugStore';
import { THEME_DEFINITIONS } from '../../themes/themeRegistry';
import { notificationService } from '../../services/notificationService';

export const TitleBar: React.FC = () => {
  const {
    sidebarVisible,
    toggleSidebar,
    bottomPanelVisible,
    toggleBottomPanel,
    setBottomPanelVisible,
    hardwareHudVisible,
    toggleHardwareHud,
    setCommandPaletteOpen,
    setAboutModalOpen,
    setSettingsModalOpen,
    setNewProjectModalOpen,
    setGitModalOpen,
    setActiveView,
    setSidebarVisible,
    setInoConverterModalOpen,
  } = useAppStore();

  const {
    projectName,
    boardConfig,
    buildProgress,
    startBuild,
    startUpload,
    cleanBuild,
    restoreOriginalFirmware,
    openProjectFolder,
  } = useProjectStore();

  const {
    activeFilePath,
    openFile,
    openFileFromDisk,
    saveFile,
    saveAll,
    createNewFileTab,
  } = useEditorStore();

  const isBuilding = buildProgress.status === 'building';
  const isUploading = buildProgress.status === 'uploading';
  const { remoteUrl, branch, push, pull, fetch } = useGitStore();
  const resetBoard = useDeviceStore((state) => state.resetBoard);
  const connection = useDeviceStore((state) => state.connection);
  const { status: debugStatus, startDebugging, stopDebugging } = useDebugStore();
  const { activeTab, setActiveTab } = usePanelStore();
  const { theme, setTheme } = useSettingsStore();
  const [vibeMenuOpen, setVibeMenuOpen] = useState(false);
  const vibeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!vibeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (vibeMenuRef.current && !vibeMenuRef.current.contains(e.target as Node)) {
        setVibeMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [vibeMenuOpen]);

  const currentThemeDef = THEME_DEFINITIONS.find((t) => t.id === theme) || THEME_DEFINITIONS[0];

  const fileMenuItems: MenuItemConfig[] = [
    {
      label: 'New File',
      shortcut: 'Ctrl+N',
      action: async () => {
        await createNewFileTab();
        notificationService.info('Created new file tab');
      },
    },
    { label: 'New Embedded Project...', action: () => setNewProjectModalOpen(true) },
    { isSeparator: true },
    {
      label: 'Open File / Sketch...',
      shortcut: 'Ctrl+Shift+O',
      action: async () => {
        const ide = (window as any).ideBackend;
        if (ide && ide.openFile) {
          const file = await ide.openFile();
          if (file && file.path) {
            if (file.isIno) {
              openFile({
                path: file.path,
                name: file.name,
                language: 'cpp',
                content: file.content,
                isDirty: false,
              });
              notificationService.info(
                `Opened sketch ${file.name}. Click "Convert Arduino .ino Sketch" to compile as independent project!`
              );
            } else {
              await openFileFromDisk(file.path);
              notificationService.success(`Opened ${file.name}`);
            }
          }
        }
      },
    },
    {
      label: 'Open Folder / Project...',
      shortcut: 'Ctrl+O',
      action: async () => {
        const res = await openProjectFolder();
        if (res && res.path) {
          notificationService.success(`Switched active project to ${res.name}`);
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Import & Convert Arduino Sketch (.ino)...',
      action: () => setInoConverterModalOpen(true),
    },
    {
      label: 'Restore Original Multi-File Firmware',
      action: async () => {
        const res = await restoreOriginalFirmware();
        if (res && res.success) {
          notificationService.success('Restored original firmware files from archive!');
          await openFileFromDisk('src/main.cpp');
        } else {
          notificationService.error(res?.error || 'No firmware archive found to restore');
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Save',
      shortcut: 'Ctrl+S',
      action: async () => {
        if (activeFilePath) {
          await saveFile(activeFilePath);
          notificationService.success('File saved');
        }
      },
    },
    {
      label: 'Save All',
      shortcut: 'Ctrl+Shift+S',
      action: async () => {
        await saveAll();
        notificationService.success('All open files saved');
      },
    },
    { isSeparator: true },
    { label: 'Preferences: Settings', shortcut: 'Ctrl+,', action: () => setSettingsModalOpen(true) },
  ];

  const dispatchEditorAction = (action: string) => {
    window.dispatchEvent(new CustomEvent('editor:action', { detail: { action } }));
  };

  const editMenuItems: MenuItemConfig[] = [
    { label: 'Undo', shortcut: 'Ctrl+Z', action: () => dispatchEditorAction('undo') },
    { label: 'Redo', shortcut: 'Ctrl+Y', action: () => dispatchEditorAction('redo') },
    { isSeparator: true },
    { label: 'Cut', shortcut: 'Ctrl+X', action: () => dispatchEditorAction('cut') },
    { label: 'Copy', shortcut: 'Ctrl+C', action: () => dispatchEditorAction('copy') },
    { label: 'Paste', shortcut: 'Ctrl+V', action: () => dispatchEditorAction('paste') },
    { isSeparator: true },
    { label: 'Find', shortcut: 'Ctrl+F', action: () => dispatchEditorAction('find') },
    { label: 'Replace', shortcut: 'Ctrl+H', action: () => dispatchEditorAction('replace') },
  ];

  const viewMenuItems: MenuItemConfig[] = [
    { label: 'Command Palette...', shortcut: 'Ctrl+Shift+P', action: () => setCommandPaletteOpen(true) },
    { isSeparator: true },
    { label: 'Toggle Primary Side Bar', shortcut: 'Ctrl+B', action: toggleSidebar },
    { label: 'Toggle Bottom Panel', shortcut: 'Ctrl+`', action: toggleBottomPanel },
    { label: 'Maximize / Restore Window', shortcut: 'Ctrl+Shift+M', action: () => (window as any).ideBackend?.windowMaximize?.() },
    { label: 'Increase Font Size', shortcut: 'Ctrl++', action: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '+', ctrlKey: true })) },
    { label: 'Decrease Font Size', shortcut: 'Ctrl+-', action: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '-', ctrlKey: true })) },
    { label: 'Reset Font Size', shortcut: 'Ctrl+0', action: () => window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', ctrlKey: true })) },
    { isSeparator: true },
    { label: 'Terminal', action: () => { setActiveTab('terminal'); setBottomPanelVisible(true); } },
    { label: 'Serial Monitor', action: () => { setActiveTab('serial'); setBottomPanelVisible(true); } },
    { label: 'Serial Plotter', action: () => { setActiveTab('plotter'); setBottomPanelVisible(true); } },
    { label: 'Build Monitor', action: () => { setActiveTab('build'); setBottomPanelVisible(true); } },
    { label: 'Problems Panel', action: () => { setActiveTab('problems'); setBottomPanelVisible(true); } },
  ];

  const gitMenuItems: MenuItemConfig[] = [
    {
      label: 'Source Control Panel',
      shortcut: 'Ctrl+Shift+G',
      action: () => {
        setActiveView('git');
        setSidebarVisible(true);
      },
    },
    { isSeparator: true },
    { label: 'Connect to GitHub Link...', action: () => setGitModalOpen(true, 'connect') },
    { label: 'Clone Repository from GitHub...', action: () => setGitModalOpen(true, 'clone') },
    { isSeparator: true },
    { label: `Push to Origin (${branch})`, action: push },
    { label: `Pull from Origin (${branch})`, action: pull },
    { label: 'Fetch from All Remotes', action: fetch },
    { isSeparator: true },
    {
      label: 'Open Repository on GitHub.com',
      action: () => {
        if (remoteUrl) {
          window.open(remoteUrl.replace(/\.git$/i, ''), '_blank');
        } else {
          setGitModalOpen(true, 'connect');
        }
      },
    },
  ];

  const buildMenuItems: MenuItemConfig[] = [
    {
      label: 'Verify / Build Firmware',
      shortcut: 'Ctrl+Shift+B',
      action: async () => {
        setActiveTab('build');
        setBottomPanelVisible(true);
        await startBuild();
      },
    },
    {
      label: 'Upload Firmware to Board',
      shortcut: 'Ctrl+Shift+U',
      action: async () => {
        setActiveTab('build');
        setBottomPanelVisible(true);
        await startUpload();
      },
    },
    {
      label: 'Clean Build Cache',
      action: async () => {
        await cleanBuild();
        notificationService.info('Build cache cleaned');
      },
    },
    { isSeparator: true },
    {
      label: debugStatus === 'paused' || debugStatus === 'running' ? 'Stop Debug Session' : 'Start Hardware Debug',
      shortcut: 'F5',
      action: async () => {
        setActiveView('debug');
        setSidebarVisible(true);
        setActiveTab('debug');
        setBottomPanelVisible(true);
        if (debugStatus === 'paused' || debugStatus === 'running') {
          await stopDebugging();
        } else {
          await startDebugging();
        }
      },
    },
    {
      label: 'Reset Target Board',
      action: async () => {
        const res = await resetBoard();
        if (res.success) {
          notificationService.info(`Triggered hardware reset${connection.port ? ` on ${connection.port}` : ''}`);
        } else {
          notificationService.error(res.error || 'Could not reset target board');
        }
      },
    },
  ];

  const toolsMenuItems: MenuItemConfig[] = [
    { label: 'Arduino Sketch Converter...', action: () => setInoConverterModalOpen(true) },
    { isSeparator: true },
    { label: 'Board Manager', action: () => { setActiveView('boards'); setSidebarVisible(true); } },
    { label: 'Library Manager', action: () => { setActiveView('libraries'); setSidebarVisible(true); } },
    { label: 'Serial & Peripheral Devices', action: () => { setActiveView('devices'); setSidebarVisible(true); } },
    { label: 'FreeRTOS Dual-Core Studio', action: () => { setActiveView('rtos'); setSidebarVisible(true); } },
    { isSeparator: true },
    {
      label: `Target: ${boardConfig.board} (${boardConfig.port || 'Auto'})`,
      action: () => notificationService.info(`Board: ${boardConfig.board} · Port: ${boardConfig.port || 'Auto'}`),
    },
  ];

  const helpMenuItems: MenuItemConfig[] = [
    { label: 'Turbo IDE Architecture', action: () => setAboutModalOpen(true) },
    { label: 'About Turbo IDE', action: () => setAboutModalOpen(true) },
  ];

  const isDebugRunning = debugStatus === 'paused' || debugStatus === 'running';

  return (
    <header className="titlebar-shell">
      {/* Left: Redesigned Brand Mark & Streamlined Menu */}
      <div className="titlebar-brand">
        <div className="titlebar-logo-lockup" onClick={() => setAboutModalOpen(true)} title="About Turbo IDE">
          <TurboIdeLogo size={22} title="Turbo IDE" />
          <span className="titlebar-brand-name">Turbo</span>
        </div>

        <nav className="titlebar-menu-nav" aria-label="Main Menu">
          <DropdownMenu label="File" items={fileMenuItems} />
          <DropdownMenu label="Edit" items={editMenuItems} />
          <DropdownMenu label="View" items={viewMenuItems} />
          <DropdownMenu label="Git" items={gitMenuItems} />
          <DropdownMenu label="Build" items={buildMenuItems} />
          <DropdownMenu label="Tools" items={toolsMenuItems} />
          <DropdownMenu label="Help" items={helpMenuItems} />
        </nav>
      </div>

      {/* Center: Command Center & Live Telemetry Pill */}
      <button
        type="button"
        className={`command-center ${isBuilding || isUploading ? 'is-busy' : ''}`}
        onClick={() => setCommandPaletteOpen(true)}
        title="Open Command Palette (Ctrl+Shift+P)"
      >
        <Search size={13.5} className="command-center-icon" />
        <span className="command-center-project">{projectName}</span>
        {isBuilding || isUploading ? (
          <span className="command-center-env is-active">
            {buildProgress.percentage}% · {isUploading ? 'Flashing' : 'Building'}
          </span>
        ) : (
          <span className="command-center-env">{boardConfig.environment}</span>
        )}
        <kbd className="command-center-kbd">Ctrl+Shift+P</kbd>
        {(isBuilding || isUploading) && (
          <span
            className="command-center-progress"
            style={{ width: `${Math.max(8, Math.min(100, buildProgress.percentage || 15))}%` }}
          />
        )}
      </button>

      {/* Right: Structured Hardware Capsule, Quick Tools & Window Controls */}
      <div className="titlebar-actions">
        {/* Build / Upload / Debug Capsule */}
        <div className="titlebar-capsule build-actions">
          <button
            type="button"
            onClick={() => {
              setActiveTab('build');
              setBottomPanelVisible(true);
              startBuild();
            }}
            disabled={isBuilding}
            title="Verify / Compile (Ctrl+R / Ctrl+Shift+B)"
            className="titlebar-primary-btn"
          >
            {isBuilding ? <Loader2 size={13.5} className="animate-spin" /> : <Check size={13.5} strokeWidth={2.5} />}
            <span>{isBuilding ? 'Compiling' : 'Verify'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('build');
              setBottomPanelVisible(true);
              startUpload();
            }}
            disabled={isUploading}
            title="Upload Firmware (Ctrl+U / Ctrl+Shift+U)"
            className="titlebar-secondary-btn"
          >
            {isUploading ? (
              <Loader2 size={13.5} className="animate-spin" />
            ) : (
              <Upload size={13.5} strokeWidth={2.2} style={{ color: 'var(--accent-bright)' }} />
            )}
            <span>{isUploading ? 'Flashing' : 'Upload'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isDebugRunning) {
                setActiveView('debug');
                setSidebarVisible(true);
                setActiveTab('debug');
                setBottomPanelVisible(true);
              } else {
                setActiveView('debug');
                setSidebarVisible(true);
                void startDebugging();
              }
            }}
            title="Run and Debug (F5 / Ctrl+Shift+D)"
            className={`titlebar-secondary-btn ${isDebugRunning ? 'is-debug-active' : ''}`}
          >
            <Bug size={13.5} style={{ color: isDebugRunning ? '#fbbf24' : 'var(--warning)' }} />
            <span>Debug</span>
          </button>
        </div>

        {/* Target Board & Port Chip */}
        <button
          type="button"
          className="board-chip"
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          title={`Board: ${boardConfig.board} on ${boardConfig.port || 'Auto'} (Click to configure)`}
        >
          <span className={`board-chip-dot ${connection.isConnected ? 'is-live' : ''}`} />
          <span className="board-chip-name">{boardConfig.board.split(' ')[0]}</span>
          <span className="board-chip-port">{boardConfig.port || 'Auto'}</span>
        </button>

        {/* Segmented Telemetry & Terminal Dock */}
        <div className="titlebar-tools-dock" role="group" aria-label="Quick Panels">
          <button
            type="button"
            onClick={() => {
              setActiveTab('terminal');
              setBottomPanelVisible(true);
            }}
            title="Terminal (Ctrl+`)"
            className={`titlebar-dock-btn ${bottomPanelVisible && activeTab === 'terminal' ? 'is-active' : ''}`}
          >
            <Terminal size={13.5} />
            <span>Term</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('serial');
              setBottomPanelVisible(true);
            }}
            title="Serial Monitor"
            className={`titlebar-dock-btn ${bottomPanelVisible && activeTab === 'serial' ? 'is-active' : ''}`}
          >
            <Radio size={13.5} />
            <span>Serial</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('plotter');
              setBottomPanelVisible(true);
            }}
            title="Real-time Serial Plotter"
            className={`titlebar-dock-btn ${bottomPanelVisible && activeTab === 'plotter' ? 'is-active' : ''}`}
          >
            <Activity size={13.5} />
            <span>Plot</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('rtos');
              setSidebarVisible(true);
            }}
            title="FreeRTOS Dual-Core Studio"
            className="titlebar-dock-btn"
          >
            <Cpu size={13.5} />
            <span>RTOS</span>
          </button>
        </div>

        {/* Layout Toggles & Visual Vibe Switcher */}
        <div className="titlebar-layout-toggles">
          <div ref={vibeMenuRef} className="titlebar-vibe-wrap">
            <button
              type="button"
              onClick={() => setVibeMenuOpen((v) => !v)}
              title={`Switch Theme (${currentThemeDef.name})`}
              aria-expanded={vibeMenuOpen}
              className={`titlebar-vibe-btn ${vibeMenuOpen ? 'is-open' : ''}`}
            >
              <span
                className="titlebar-vibe-dot"
                style={{ background: currentThemeDef.swatches[2] }}
              />
              <Palette size={13} style={{ color: 'var(--accent-bright)' }} />
              <span>{currentThemeDef.name}</span>
            </button>

            {vibeMenuOpen && (
              <div className="vibe-popover animate-fadeIn" role="menu" aria-label="Choose IDE Theme">
                <div className="vibe-popover-header">
                  <span>Workspace Vibe</span>
                  <small>{THEME_DEFINITIONS.length} themes</small>
                </div>
                <div className="vibe-popover-list">
                  {THEME_DEFINITIONS.map((def) => {
                    const selected = def.id === theme;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        className={`vibe-option ${selected ? 'is-selected' : ''}`}
                        onClick={() => {
                          setTheme(def.id);
                          setVibeMenuOpen(false);
                          notificationService.info(`Theme: ${def.name}`);
                        }}
                      >
                        <span className="vibe-swatches">
                          {def.swatches.map((color, idx) => (
                            <span key={idx} style={{ backgroundColor: color }} />
                          ))}
                        </span>
                        <span className="vibe-copy">
                          <strong>{def.name}</strong>
                          <small>{def.note}</small>
                        </span>
                        {selected && <Check size={13} style={{ color: 'var(--accent-bright)' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={toggleSidebar}
            title="Toggle Primary Sidebar (Ctrl+B)"
            className={`titlebar-icon-btn ${sidebarVisible ? 'is-active' : ''}`}
          >
            <SidebarIcon size={15} />
          </button>
          <button
            type="button"
            onClick={toggleBottomPanel}
            title="Toggle Bottom Panel (Ctrl+`)"
            className={`titlebar-icon-btn ${bottomPanelVisible ? 'is-active' : ''}`}
          >
            <PanelBottom size={15} />
          </button>
          <button
            type="button"
            onClick={toggleHardwareHud}
            title="Toggle Silicon Telemetry HUD"
            className={`titlebar-icon-btn ${hardwareHudVisible ? 'is-active' : ''}`}
          >
            <PanelRight size={15} />
          </button>
        </div>

        <div className="titlebar-divider" />

        {/* Window Controls */}
        <div className="titlebar-window-controls">
          <button
            type="button"
            onClick={() => (window as any).ideBackend?.windowMinimize?.()}
            className="titlebar-win-btn"
            title="Minimize"
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            onClick={() => (window as any).ideBackend?.windowMaximize?.()}
            className="titlebar-win-btn"
            title="Maximize"
          >
            <Square size={12} />
          </button>
          <button
            type="button"
            onClick={() => (window as any).ideBackend?.windowClose?.()}
            className="titlebar-win-btn is-close"
            title="Close"
          >
            <X size={14.5} />
          </button>
        </div>
      </div>
    </header>
  );
};
