import React from 'react';
import {
  Cpu,
  Hammer,
  Upload,
  Bug,
  PanelBottom,
  Sidebar as SidebarIcon,
  Minus,
  Square,
  X,
  Search,
  Check,
  ArrowRight,
  Loader2,
  ChevronDown,
  Radio,
  Activity,
  Terminal,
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
import { notificationService } from '../../services/notificationService';

export const TitleBar: React.FC = () => {
  const {
    sidebarVisible,
    toggleSidebar,
    bottomPanelVisible,
    toggleBottomPanel,
    setBottomPanelVisible,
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
  const { remoteUrl, branch, push, pull, fetch, commit } = useGitStore();
  const resetBoard = useDeviceStore((state) => state.resetBoard);
  const { status: debugStatus, startDebugging, stopDebugging } = useDebugStore();
  const { setActiveTab } = usePanelStore();
  const { theme } = useSettingsStore();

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
    { label: 'Serial Monitor', action: () => { setActiveTab('serial'); if (!bottomPanelVisible) toggleBottomPanel(); } },
    { label: 'Serial Plotter', action: () => { setActiveTab('plotter'); if (!bottomPanelVisible) toggleBottomPanel(); } },
    { label: 'Build Monitor', action: () => { setActiveTab('build'); if (!bottomPanelVisible) toggleBottomPanel(); } },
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
    {
      label: 'Connect to GitHub Link...',
      action: () => setGitModalOpen(true, 'connect'),
    },
    {
      label: 'Clone Repository from GitHub...',
      action: () => setGitModalOpen(true, 'clone'),
    },
    { isSeparator: true },
    {
      label: `Push to Origin (${branch})`,
      action: push,
    },
    {
      label: `Pull from Origin (${branch})`,
      action: pull,
    },
    {
      label: 'Fetch from All Remotes',
      action: fetch,
    },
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
      label: 'Build Firmware (Turbo Ninja)',
      shortcut: 'Ctrl+Shift+B',
      action: async () => {
        setActiveTab('build');
        await startBuild();
      },
    },
    {
      label: 'Clean Build Cache',
      action: cleanBuild,
    },
    {
      label: 'Build Monitor',
      action: () => { setActiveTab('build'); setBottomPanelVisible(true); },
    },
    { isSeparator: true },
    {
      label: 'Start Debugging (Run & Debug)',
      shortcut: 'F5',
      action: async () => {
        setActiveView('debug');
        setSidebarVisible(true);
        await startDebugging();
      },
    },
    {
      label: 'Stop Debugging',
      shortcut: 'Shift+F5',
      action: async () => {
        await stopDebugging();
      },
    },
    {
      label: 'Debug Console',
      action: () => { setActiveTab('debug'); setBottomPanelVisible(true); },
    },
  ];

  const uploadMenuItems: MenuItemConfig[] = [
    {
      label: 'Upload Firmware to Board',
      shortcut: 'Ctrl+Shift+U',
      action: async () => {
        setActiveTab('build');
        await startUpload();
      },
    },
    {
      label: 'Reset Target Board',
      action: async () => {
        const result = await resetBoard();
        if (result.success) {
          notificationService.success(`Reset signal sent to ${boardConfig.port}`);
        } else {
          notificationService.error(result.error || 'Unable to reset the target board');
        }
      },
    },
  ];

  const terminalMenuItems: MenuItemConfig[] = [
    {
      label: 'New Terminal',
      shortcut: 'Ctrl+Shift+`',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
      },
    },
    { isSeparator: true },
    {
      label: 'Launch Claude Code AI CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'claude' } }));
      },
    },
    {
      label: 'Launch GitHub Copilot CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'copilot' } }));
      },
    },
    {
      label: 'Launch Antigravity Agentic CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'antigravity' } }));
      },
    },
    { isSeparator: true },
    {
      label: 'Check Git Status',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'git status' } }));
      },
    },
    {
      label: 'Clear Terminal Screen',
      shortcut: 'Ctrl+K',
      action: () => {
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'cls' } }));
      },
    },
  ];

  const toolsMenuItems: MenuItemConfig[] = [
    {
      label: 'Arduino Sketch Converter...',
      action: () => setInoConverterModalOpen(true),
    },
    {
      label: 'Library Manager',
      action: () => { setActiveView('libraries'); setSidebarVisible(true); },
    },
    { isSeparator: true },
    {
      label: `Board: "${boardConfig.board}"`,
      action: () => notificationService.info(`Board selected: ${boardConfig.board}`),
    },
    {
      label: `Port: "${boardConfig.port}"`,
      action: () => notificationService.info(`Target port: ${boardConfig.port}`),
    },
    { isSeparator: true },
  ];

  const helpMenuItems: MenuItemConfig[] = [
    { label: 'Turbo IDE Architecture', action: () => setAboutModalOpen(true) },
    { label: 'About Turbo IDE', action: () => setAboutModalOpen(true) },
  ];

  return (
    <div
      className="titlebar-shell"
      style={{
        height: 'var(--titlebar-height, 44px)',
        backgroundColor: 'var(--bg-titlebar)',
        borderBottom: '1px solid var(--border-primary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 12px',
        fontSize: '13px',
        userSelect: 'none',
      }}
    >
      {/* Left: Branding & Main Menus */}
      <div className="titlebar-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <TurboIdeLogo
          size={22}
          title="Turbo IDE"
          style={{
            marginRight: '4px',
            borderRadius: '5px',
          }}
        />

        <nav style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <DropdownMenu label="File" items={fileMenuItems} />
          <DropdownMenu label="Edit" items={editMenuItems} />
          <DropdownMenu label="View" items={viewMenuItems} />
          <DropdownMenu label="Git" items={gitMenuItems} />
          <DropdownMenu label="Build" items={buildMenuItems} />
          <DropdownMenu label="Upload" items={uploadMenuItems} />
          <DropdownMenu label="Terminal" items={terminalMenuItems} />
          <DropdownMenu label="Tools" items={toolsMenuItems} />
          <DropdownMenu label="Help" items={helpMenuItems} />
        </nav>
      </div>

      {/* Center: Project name & Command Center */}
      <div
        className="command-center"
        onClick={() => setCommandPaletteOpen(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: 'var(--bg-main)',
          border: '1px solid var(--border-secondary)',
          borderRadius: '7px',
          padding: '5px 14px',
          minWidth: '320px',
          maxWidth: '440px',
          height: '30px',
          cursor: 'pointer',
          color: 'var(--text-secondary)',
          fontSize: '12.5px',
          justifyContent: 'center',
          transition: 'all 150ms ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-primary)')}
        onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-secondary)')}
      >
        <Search size={15} color="var(--text-muted)" />
        <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{projectName}</span>
        <span style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>({boardConfig.environment})</span>
      </div>

      {/* Right: Arduino IDE Quick Action Buttons & Window Controls */}
      <div className="titlebar-actions" style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
        {/* Arduino IDE Quick-Action Buttons */}
        <div className="build-actions" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {/* 1. Arduino IDE Verify (Compile) Button */}
          <button
            onClick={() => {
              setActiveTab('build');
              setBottomPanelVisible(true);
              startBuild();
            }}
            disabled={isBuilding}
            title="Verify / Compile (Ctrl+R / Ctrl+Shift+B) - Compiles sketch and checks for errors"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'var(--accent-primary)',
              color: '#ffffff',
              padding: '4px 11px',
              height: '26px',
              borderRadius: 'var(--radius-small)',
              border: 'none',
              fontSize: '12px',
              fontWeight: 600,
              cursor: isBuilding ? 'default' : 'pointer',
              transition: 'all 150ms ease',
            }}
            onMouseEnter={(e) => {
              if (!isBuilding) e.currentTarget.style.backgroundColor = 'var(--accent-hover)';
            }}
            onMouseLeave={(e) => {
              if (!isBuilding) e.currentTarget.style.backgroundColor = 'var(--accent-primary)';
            }}
          >
            {isBuilding ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Check size={14} strokeWidth={2.6} />
            )}
            <span>{isBuilding ? 'Compiling...' : 'Verify'}</span>
          </button>

          {/* 2. Arduino IDE Upload Button */}
          <button
            onClick={() => {
              setActiveTab('build');
              setBottomPanelVisible(true);
              startUpload();
            }}
            disabled={isUploading}
            title="Upload Firmware (Ctrl+U / Ctrl+Shift+U) - Compiles and flashes to microcontroller"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'var(--bg-hover)',
              color: 'var(--text-primary)',
              padding: '4px 11px',
              height: '26px',
              borderRadius: 'var(--radius-small)',
              border: '1px solid var(--border-primary)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: isUploading ? 'default' : 'pointer',
              transition: 'all 150ms ease',
            }}
            onMouseEnter={(e) => {
              if (!isUploading) e.currentTarget.style.borderColor = 'var(--accent-primary)';
            }}
            onMouseLeave={(e) => {
              if (!isUploading) e.currentTarget.style.borderColor = 'var(--border-primary)';
            }}
          >
            {isUploading ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <ArrowRight size={14} strokeWidth={2.6} color="var(--accent-primary)" />
            )}
            <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
          </button>
        </div>

        {/* Board & Port Chip */}
        <div
          className="board-chip"
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          title={`Board: ${boardConfig.board} on ${boardConfig.port} (Click to open Board Manager)`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: 'var(--radius-small)',
            padding: '3px 9px',
            height: '26px',
            fontSize: '12px',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            fontWeight: 500,
          }}
          onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-primary)')}
          onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-secondary)')}
        >
          <div style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: 'var(--success)' }} />
          <span>{boardConfig.board.split(' ')[0]}</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>({boardConfig.port || 'Auto'})</span>
        </div>

        <button
          onClick={() => {
            if (debugStatus === 'paused' || debugStatus === 'running') {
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
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: debugStatus === 'paused' || debugStatus === 'running' ? 'rgba(250, 204, 21, 0.16)' : 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 8px',
            height: '28px',
            borderRadius: 'var(--radius-small)',
            border: debugStatus === 'paused' || debugStatus === 'running' ? '1px solid rgba(250, 204, 21, 0.45)' : '1px solid var(--border-primary)',
            fontSize: '11.5px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <Bug size={14} color={debugStatus === 'paused' || debugStatus === 'running' ? '#facc15' : '#f59e0b'} />
          <span>Debug</span>
        </button>

        {/* Serial Monitor & Plotter Quick Access */}
        <button
          onClick={() => {
            setActiveTab('terminal');
            setBottomPanelVisible(true);
          }}
          title="Open Embedded Interactive Terminal (Ctrl+`)"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 8px',
            height: '28px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '11.5px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <Terminal size={14} color="#4EC9B0" />
          <span>Terminal</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('serial');
            setBottomPanelVisible(true);
          }}
          title="Open Serial Monitor"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 8px',
            height: '28px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '11.5px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <Terminal size={14} color="#569CD6" />
          <span>Monitor</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('plotter');
            setBottomPanelVisible(true);
          }}
          title="Open Real-time Serial Plotter"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 8px',
            height: '28px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '11.5px',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <Activity size={14} color="#34D399" />
          <span>Plotter</span>
        </button>

        <div className="titlebar-divider" style={{ width: '1px', height: '20px', backgroundColor: 'var(--border-primary)', margin: '0 3px' }} />

        {/* Panel Layout Controls */}
        <button
          onClick={toggleSidebar}
          title="Toggle Primary Sidebar (Ctrl+B)"
          style={{
            padding: '5px',
            height: '28px',
            width: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '4px',
            color: sidebarVisible ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <SidebarIcon size={16} />
        </button>

        <button
          onClick={toggleBottomPanel}
          title="Toggle Bottom Panel (Ctrl+`)"
          style={{
            padding: '5px',
            height: '28px',
            width: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '4px',
            color: bottomPanelVisible ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <PanelBottom size={16} />
        </button>

        <div className="titlebar-divider" style={{ width: '1px', height: '20px', backgroundColor: 'var(--border-primary)', margin: '0 3px' }} />

        {/* Window controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <button
            onClick={() => (window as any).ideBackend?.windowMinimize?.()}
            style={{ padding: '6px 8px', height: '30px', width: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', borderRadius: '4px' }}
            title="Minimize"
          >
            <Minus size={14} />
          </button>
          <button
            onClick={() => (window as any).ideBackend?.windowMaximize?.()}
            style={{ padding: '6px 8px', height: '30px', width: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', borderRadius: '4px' }}
            title="Maximize"
          >
            <Square size={13} />
          </button>
          <button
            onClick={() => (window as any).ideBackend?.windowClose?.()}
            style={{ padding: '6px 8px', height: '30px', width: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', borderRadius: '4px' }}
            title="Close"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
