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
} from 'lucide-react';
import { DropdownMenu, MenuItemConfig } from '../menus/DropdownMenu';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { usePanelStore } from '../../stores/panelStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useGitStore } from '../../stores/gitStore';
import { notificationService } from '../../services/notificationService';

export const TitleBar: React.FC = () => {
  const {
    sidebarVisible,
    toggleSidebar,
    bottomPanelVisible,
    toggleBottomPanel,
    setCommandPaletteOpen,
    setAboutModalOpen,
    setSettingsModalOpen,
    setNewProjectModalOpen,
    setGitModalOpen,
    setActiveView,
    setSidebarVisible,
  } = useAppStore();

  const { projectName, boardConfig, startBuild, startUpload, cleanBuild } = useProjectStore();
  const { remoteUrl, branch, push, pull, fetch, commit } = useGitStore();
  const { setActiveTab } = usePanelStore();
  const { theme, setTheme } = useSettingsStore();

  const fileMenuItems: MenuItemConfig[] = [
    { label: 'New File', shortcut: 'Ctrl+N', action: () => notificationService.info('New file created') },
    { label: 'New Project...', action: () => setNewProjectModalOpen(true) },
    { label: 'Clone from GitHub...', action: () => setGitModalOpen(true, 'clone') },
    { isSeparator: true },
    { label: 'Open Folder / Project...', shortcut: 'Ctrl+O', action: () => notificationService.info('Open Project dialog') },
    { label: 'Save', shortcut: 'Ctrl+S', action: () => notificationService.success('File saved') },
    { label: 'Save All', shortcut: 'Ctrl+Shift+S', action: () => notificationService.success('All files saved') },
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
      label: 'Build Firmware (PlatformIO)',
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
      action: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    },
  ];

  const helpMenuItems: MenuItemConfig[] = [
    { label: 'Documentation', action: () => window.open('https://docs.platformio.org', '_blank') },
    { label: 'About Custom IDE', action: () => setAboutModalOpen(true) },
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: '6px' }}>
          <Cpu size={18} color="var(--accent-primary)" />
          <span style={{ fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '0.3px' }}>
            Micro IDE
          </span>
        </div>

        <nav style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
          <DropdownMenu label="File" items={fileMenuItems} />
          <DropdownMenu label="Edit" items={editMenuItems} />
          <DropdownMenu label="View" items={viewMenuItems} />
          <DropdownMenu label="Git" items={gitMenuItems} />
          <DropdownMenu label="Build" items={buildMenuItems} />
          <DropdownMenu label="Upload" items={uploadMenuItems} />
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
          borderRadius: 'var(--radius-small)',
          padding: '3px 12px',
          width: '320px',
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

      {/* Right: Build/Upload Actions & Window Controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <button
          onClick={() => {
            setActiveTab('build');
            startBuild();
          }}
          title="Build Firmware (Ctrl+Shift+B)"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: 'var(--bg-hover)',
            color: 'var(--text-primary)',
            padding: '3px 8px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid var(--border-primary)',
            fontSize: '11px',
            fontWeight: 500,
          }}
        >
          <Hammer size={13} color="var(--accent-primary)" />
          <span>Build</span>
        </button>

        <button
          onClick={() => {
            setActiveTab('build');
            startUpload();
          }}
          title="Upload Firmware (Ctrl+Shift+U)"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: 'var(--accent-primary)',
            color: '#ffffff',
            padding: '3px 8px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid transparent',
            fontSize: '11px',
            fontWeight: 500,
          }}
        >
          <Upload size={13} />
          <span>Upload</span>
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
