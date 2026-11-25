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
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { usePanelStore } from '../../stores/panelStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useGitStore } from '../../stores/gitStore';
import { useDeviceStore } from '../../stores/deviceStore';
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
  } = useAppStore();

  const {
    projectName,
    boardConfig,
    buildProgress,
    startBuild,
    startUpload,
    cleanBuild,
    convertInoSketch,
    restoreOriginalFirmware,
    openProjectFolder,
    installZipLibrary,
    installGitLibrary,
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
  const { setActiveTab } = usePanelStore();
  const { theme, setTheme } = useSettingsStore();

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
          await openFileFromDisk('src/main.cpp');
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Convert Arduino .ino into New Project...',
      action: async () => {
        const res = await convertInoSketch({ asNewProject: true });
        if (res && res.success) {
          notificationService.success(
            `Created standalone project "${res.projectName}" for ${res.boardProfile?.name || 'ESP32'}!`
          );
          await openFileFromDisk('src/main.cpp');
        } else if (res && !res.canceled) {
          notificationService.error(res.error || 'Conversion failed');
        }
      },
    },
    {
      label: 'Convert Arduino .ino into Current Workspace',
      action: async () => {
        const res = await convertInoSketch({ asNewProject: false });
        if (res && res.success) {
          notificationService.success(
            `Transpiled sketch into current workspace! ${res.prototypesExtracted} prototypes generated.`
          );
          await openFileFromDisk('src/main.cpp');
        } else if (res && !res.canceled) {
          notificationService.error(res.error || 'Conversion failed');
        }
      },
    },
    {
      label: 'Add .ZIP Library (Arduino standard)...',
      action: async () => {
        try {
          const res = await installZipLibrary();
          if (res && res.success) {
            notificationService.success(`Installed library "${res.name}" v${res.version} into lib/!`);
          } else if (res && !res.canceled) {
            notificationService.error(res.error || 'Failed to install ZIP library');
          }
        } catch (e: any) {
          notificationService.error(e.message);
        }
      },
    },
    {
      label: 'Install Library from GitHub Link...',
      action: async () => {
        const url = window.prompt('Enter GitHub repository link (e.g. https://github.com/bblanchon/ArduinoJson):');
        if (url && url.trim()) {
          try {
            const res = await installGitLibrary(url.trim());
            if (res && res.success) {
              notificationService.success(`Installed library "${res.name}" from GitHub!`);
            } else {
              notificationService.error(res?.error || 'Failed to install library from GitHub');
            }
          } catch (e: any) {
            notificationService.error(e.message);
          }
        }
      },
    },
    { isSeparator: true },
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
    { label: 'Clone from GitHub...', action: () => setGitModalOpen(true, 'clone') },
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

  const editMenuItems: MenuItemConfig[] = [
    { label: 'Undo', shortcut: 'Ctrl+Z', action: () => {} },
    { label: 'Redo', shortcut: 'Ctrl+Y', action: () => {} },
    { isSeparator: true },
    { label: 'Cut', shortcut: 'Ctrl+X', action: () => {} },
    { label: 'Copy', shortcut: 'Ctrl+C', action: () => {} },
    { label: 'Paste', shortcut: 'Ctrl+V', action: () => {} },
    { isSeparator: true },
    { label: 'Find', shortcut: 'Ctrl+F', action: () => {} },
    { label: 'Replace', shortcut: 'Ctrl+H', action: () => {} },
  ];

  const viewMenuItems: MenuItemConfig[] = [
    { label: 'Command Palette...', shortcut: 'Ctrl+Shift+P', action: () => setCommandPaletteOpen(true) },
    { isSeparator: true },
    { label: 'Toggle Primary Side Bar', shortcut: 'Ctrl+B', action: toggleSidebar },
    { label: 'Toggle Bottom Panel', shortcut: 'Ctrl+`', action: toggleBottomPanel },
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
      label: 'Convert Arduino .ino Sketch...',
      action: async () => {
        const res = await convertInoSketch();
        if (res && res.success) {
          notificationService.success(`Converted ${res.boardProfile.name} sketch! Generated ${res.prototypesExtracted} prototypes.`);
        } else if (res && !res.canceled) {
          notificationService.error(res.error || 'Conversion failed');
        }
      },
    },
    {
      label: 'Clean Build Cache',
      action: cleanBuild,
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
      label: 'Run Turbo Build Task',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'turbo-embed build\r\n');
        }
      },
    },
    {
      label: 'Run Flash / Upload Task',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'turbo-embed upload\r\n');
        }
      },
    },
    {
      label: 'Run Serial Monitor',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'turbo-embed monitor\r\n');
        }
      },
    },
    {
      label: 'Run AetherForge Compiler (aetherforge build)',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'aetherforge build\r\n');
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Launch Claude Code AI CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'claude\r\n');
        }
      },
    },
    {
      label: 'Launch GitHub Copilot CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'copilot\r\n');
        }
      },
    },
    {
      label: 'Launch Antigravity Agentic CLI',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'antigravity\r\n');
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Check Git Status',
      action: () => {
        setActiveTab('terminal');
        setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'git status\r\n');
        }
      },
    },
    {
      label: 'Clear Terminal Screen',
      shortcut: 'Ctrl+K',
      action: () => {
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'cls\r\n');
        }
      },
    },
  ];

  const toolsMenuItems: MenuItemConfig[] = [
    {
      label: `Board: "${boardConfig.board}"`,
      action: () => notificationService.info(`Board selected: ${boardConfig.board}`),
    },
    {
      label: `Port: "${boardConfig.port}"`,
      action: () => notificationService.info(`Target port: ${boardConfig.port}`),
    },
    { isSeparator: true },
    {
      label: 'Toggle Theme',
      action: () => setTheme(theme === 'dark' ? 'darcula' : theme === 'darcula' ? 'light' : 'dark'),
    },
  ];

  const helpMenuItems: MenuItemConfig[] = [
    { label: 'CircuitForge Architecture', action: () => setAboutModalOpen(true) },
    { label: 'About CircuitForge', action: () => setAboutModalOpen(true) },
  ];

  return (
    <div
      style={{
        height: 'var(--titlebar-height)',
        backgroundColor: 'var(--bg-titlebar)',
        borderBottom: '1px solid var(--border-primary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 8px',
        fontSize: '12px',
        userSelect: 'none',
      }}
    >
      {/* Left: Branding & Main Menus */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <img
          src="/circuitforge.svg"
          alt="CircuitForge"
          title="CircuitForge"
          style={{
            width: '22px',
            height: '22px',
            marginRight: '2px',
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
        onClick={() => setCommandPaletteOpen(true)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          backgroundColor: 'var(--bg-main)',
          border: '1px solid var(--border-secondary)',
          borderRadius: '6px',
          padding: '4px 12px',
          width: '360px',
          cursor: 'pointer',
          color: 'var(--text-secondary)',
          fontSize: '12px',
          justifyContent: 'center',
          transition: 'border-color 150ms ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'var(--accent-primary)')}
        onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-secondary)')}
      >
        <Search size={14} color="var(--text-muted)" />
        <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{projectName}</span>
        <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>({boardConfig.environment})</span>
      </div>

      {/* Right: Arduino IDE Quick Action Buttons & Window Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        {/* Arduino IDE Quick-Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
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
              gap: '4px',
              backgroundColor: theme === 'darcula' ? 'var(--accent-primary)' : (isBuilding ? 'var(--accent-primary)' : '#00979C'),
              color: '#ffffff',
              padding: '3px 9px',
              borderRadius: '13px',
              border: 'none',
              fontSize: '11px',
              fontWeight: 700,
              cursor: isBuilding ? 'default' : 'pointer',
              boxShadow: '0 2px 6px rgba(0, 151, 156, 0.4)',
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
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Check size={14} strokeWidth={3} />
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
              gap: '4px',
              backgroundColor: theme === 'darcula' ? 'var(--accent-primary)' : (isUploading ? 'var(--accent-primary)' : '#00979C'),
              color: '#ffffff',
              padding: '3px 9px',
              borderRadius: '13px',
              border: 'none',
              fontSize: '11px',
              fontWeight: 700,
              cursor: isUploading ? 'default' : 'pointer',
              boxShadow: '0 2px 6px rgba(0, 151, 156, 0.4)',
              transition: 'all 150ms ease',
            }}
            onMouseEnter={(e) => {
              if (!isUploading) e.currentTarget.style.backgroundColor = 'var(--accent-hover)';
            }}
            onMouseLeave={(e) => {
              if (!isUploading) e.currentTarget.style.backgroundColor = 'var(--accent-primary)';
            }}
          >
            {isUploading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <ArrowRight size={14} strokeWidth={3} />
            )}
            <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
          </button>
        </div>

        {/* Board & Port Chip */}
        <div
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          title={`Board: ${boardConfig.board} on ${boardConfig.port} (Click to open Board Manager)`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '5px',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-secondary)',
            borderRadius: '12px',
            padding: '2px 8px',
            fontSize: '11px',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            fontWeight: 500,
          }}
          onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#00979C')}
          onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'var(--border-secondary)')}
        >
          <div style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#00979C' }} />
          <span>{boardConfig.board.split(' ')[0]}</span>
          <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>({boardConfig.port})</span>
        </div>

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
            gap: '3px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 6px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          <Terminal size={12} color="#4EC9B0" />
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
            gap: '3px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 6px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          <Terminal size={12} color="#569CD6" />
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
            gap: '3px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 6px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          <Activity size={12} color="#34D399" />
          <span>Plotter</span>
        </button>

        <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-primary)', margin: '0 4px' }} />

        {/* Panel Layout Controls */}
        <button
          onClick={toggleSidebar}
          title="Toggle Primary Sidebar (Ctrl+B)"
          style={{
            padding: '4px',
            borderRadius: '3px',
            color: sidebarVisible ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <SidebarIcon size={15} />
        </button>

        <button
          onClick={toggleBottomPanel}
          title="Toggle Bottom Panel (Ctrl+`)"
          style={{
            padding: '4px',
            borderRadius: '3px',
            color: bottomPanelVisible ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <PanelBottom size={15} />
        </button>

        <div style={{ width: '1px', height: '18px', backgroundColor: 'var(--border-primary)', margin: '0 4px' }} />

        {/* Window controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <button
            onClick={() => (window as any).ideBackend?.windowMinimize?.()}
            style={{ padding: '4px 6px', color: 'var(--text-secondary)' }}
            title="Minimize"
          >
            <Minus size={13} />
          </button>
          <button
            onClick={() => (window as any).ideBackend?.windowMaximize?.()}
            style={{ padding: '4px 6px', color: 'var(--text-secondary)' }}
            title="Maximize"
          >
            <Square size={12} />
          </button>
          <button
            onClick={() => (window as any).ideBackend?.windowClose?.()}
            style={{ padding: '4px 6px', color: 'var(--text-secondary)' }}
            title="Close"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
