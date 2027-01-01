import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Bug,
  PanelBottom,
  Sidebar as SidebarIcon,
  Minus,
  Square,
  X,
  Search,
  Check,
  Upload,
  Loader2,
  Radio,
  Terminal,
  Trash2,
} from 'lucide-react';
import { DropdownMenu, MenuItemConfig } from '../menus/DropdownMenu';
import { TurboIdeLogo } from '../common/BrandLogo';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { usePanelStore } from '../../stores/panelStore';
import { useGitStore } from '../../stores/gitStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useDebugStore } from '../../stores/debugStore';
import { useToolchainStore } from '../../stores/toolchainStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { notificationService } from '../../services/notificationService';
import { platformioService } from '../../services/platformioService';
import {
  BOARD_DEFINITIONS,
  CORE_AFFINITY_OPTIONS,
  CORE_DEBUG_LEVEL_OPTIONS,
  CPU_FREQ_OPTIONS,
  DEFAULT_ESP32_TOOL_OPTIONS,
  ERASE_FLASH_OPTIONS,
  FLASH_FREQ_OPTIONS,
  FLASH_MODE_OPTIONS,
  FLASH_SIZE_OPTIONS,
  JTAG_ADAPTER_OPTIONS,
  PARTITION_SCHEME_OPTIONS,
  PROGRAMMER_OPTIONS,
  PSRAM_OPTIONS,
  STANDARD_ARDUINO_LIBRARIES,
  getBoardToolDefaults,
  isEsp32BoardConfig,
  UPLOAD_SPEED_OPTIONS,
  ZIGBEE_MODE_OPTIONS,
  Esp32ToolsOption,
  resolveLibraryHeader,
} from '../../constants/esp32Tools';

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
    setConfigureUploadModalOpen,
    setSetupModalOpen,
  } = useAppStore(
    useShallow((s) => ({
      sidebarVisible: s.sidebarVisible,
      toggleSidebar: s.toggleSidebar,
      bottomPanelVisible: s.bottomPanelVisible,
      toggleBottomPanel: s.toggleBottomPanel,
      setBottomPanelVisible: s.setBottomPanelVisible,
      setCommandPaletteOpen: s.setCommandPaletteOpen,
      setAboutModalOpen: s.setAboutModalOpen,
      setSettingsModalOpen: s.setSettingsModalOpen,
      setNewProjectModalOpen: s.setNewProjectModalOpen,
      setGitModalOpen: s.setGitModalOpen,
      setActiveView: s.setActiveView,
      setSidebarVisible: s.setSidebarVisible,
      setInoConverterModalOpen: s.setInoConverterModalOpen,
      setConfigureUploadModalOpen: s.setConfigureUploadModalOpen,
      setSetupModalOpen: s.setSetupModalOpen,
    }))
  );

  const {
    projectName,
    projectPath,
    boardConfig,
    buildProgress,
    startBuild,
    startUpload,
    cleanBuild,
    restoreOriginalFirmware,
    openProjectFolder,
    closeWorkspace,
    libraries,
    setBoardConfig,
    selectPortWithBoardRestore,
    loadLibraries,
    loadFileTree,
  } = useProjectStore(
    useShallow((s) => ({
      projectName: s.projectName,
      projectPath: s.projectPath,
      boardConfig: s.boardConfig,
      buildProgress: s.buildProgress,
      startBuild: s.startBuild,
      startUpload: s.startUpload,
      cleanBuild: s.cleanBuild,
      restoreOriginalFirmware: s.restoreOriginalFirmware,
      openProjectFolder: s.openProjectFolder,
      closeWorkspace: s.closeWorkspace,
      libraries: s.libraries,
      setBoardConfig: s.setBoardConfig,
      selectPortWithBoardRestore: s.selectPortWithBoardRestore,
      loadLibraries: s.loadLibraries,
      loadFileTree: s.loadFileTree,
    }))
  );

  const {
    activeFilePath,
    openFile,
    openFileFromDisk,
    saveFile,
    saveAll,
    createNewFileTab,
  } = useEditorStore(
    useShallow((s) => ({
      activeFilePath: s.activeFilePath,
      openFile: s.openFile,
      openFileFromDisk: s.openFileFromDisk,
      saveFile: s.saveFile,
      saveAll: s.saveAll,
      createNewFileTab: s.createNewFileTab,
    }))
  );

  const isBuilding = buildProgress.status === 'building';
  const isUploading = buildProgress.status === 'uploading';
  const { remoteUrl, branch, push, pull, fetch } = useGitStore(
    useShallow((s) => ({
      remoteUrl: s.remoteUrl,
      branch: s.branch,
      push: s.push,
      pull: s.pull,
      fetch: s.fetch,
    }))
  );
  const resetBoard = useDeviceStore((state) => state.resetBoard);
  const connection = useDeviceStore((state) => state.connection);
  const availablePorts = useDeviceStore((state) => state.availablePorts);
  const scanPorts = useDeviceStore((state) => state.scanPorts);
  const { status: debugStatus, startDebugging, stopDebugging } = useDebugStore(
    useShallow((s) => ({
      status: s.status,
      startDebugging: s.startDebugging,
      stopDebugging: s.stopDebugging,
    }))
  );
  const { activeTab, setActiveTab, addOutputLog } = usePanelStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
      addOutputLog: s.addOutputLog,
    }))
  );
  const { autoSave, autoSaveDelayMs, setAutoSave, setAutoSaveDelayMs } = useSettingsStore(
    useShallow((s) => ({
      autoSave: s.autoSave,
      autoSaveDelayMs: s.autoSaveDelayMs,
      setAutoSave: s.setAutoSave,
      setAutoSaveDelayMs: s.setAutoSaveDelayMs,
    }))
  );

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
    {
      label: 'Close Folder / Fresh Workspace',
      action: async () => {
        await closeWorkspace();
        notificationService.info('Workspace closed — fresh Welcome UI ready');
      },
    },
    { isSeparator: true },
    {
      label: 'Import & Convert Arduino Sketch (.ino)...',
      action: () =>
        setInoConverterModalOpen(
          true,
          activeFilePath && /\.ino$/i.test(activeFilePath) ? activeFilePath : undefined
        ),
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
          const ok = await saveFile(activeFilePath);
          if (ok) notificationService.success('File saved');
          else notificationService.error('Could not save file');
        }
      },
    },
    {
      label: 'Save All',
      shortcut: 'Ctrl+Shift+S',
      action: async () => {
        const ok = await saveAll();
        if (ok) notificationService.success('All open files saved');
        else notificationService.error('Could not save one or more files');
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
    { label: 'Problems Panel', action: () => { setActiveTab('problems'); setBottomPanelVisible(true); } },
    { label: 'Output Panel', action: () => { setActiveTab('output'); setBottomPanelVisible(true); } },
    { label: 'Build Monitor', action: () => { setActiveTab('build'); setBottomPanelVisible(true); } },
    { label: 'Debug Console', action: () => { setActiveTab('debug'); setBottomPanelVisible(true); } },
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

  const activePort = connection.port || boardConfig.port || '';

  const makeToolOptionSubmenu = (
    label: string,
    field: Exclude<keyof typeof DEFAULT_ESP32_TOOL_OPTIONS, 'optimizeForDebugging'>,
    options: Esp32ToolsOption[],
    fallback: string
  ): MenuItemConfig => {
    const currentValue = (boardConfig[field] as string) || fallback;
    return {
      label,
      hint: currentValue,
      children: options.map((opt) => ({
        label: opt.label,
        checked: currentValue === opt.value,
        action: () => {
          setBoardConfig({ [field]: opt.value });
          if (field === 'jtagAdapter') {
            void useDebugStore.getState().refreshCapabilities();
          }
          notificationService.info(`${label}: ${opt.label}`);
        },
      })),
    };
  };

  const handleAutoFormat = () => {
    if (!activeFilePath || activeFilePath.startsWith('virtual://')) {
      notificationService.warning('Open a source file to auto format.');
      return;
    }
    window.dispatchEvent(new CustomEvent('editor:action', { detail: { action: 'format' } }));
    notificationService.success('Formatted current file');
  };

  const handleArchiveSketch = async () => {
    await saveAll();
    const res = await platformioService.archiveSketch();
    if (res?.canceled) return;
    if (res?.success) {
      notificationService.success(`Sketch archived to ${res.path}`);
    } else {
      notificationService.error(res?.error || 'Could not archive sketch');
    }
  };

  const handleGetBoardInfo = async () => {
    const info = await platformioService.getBoardInfo(activePort || undefined);
    if (!info?.success) {
      notificationService.error(info?.error || 'Could not read board information');
      return;
    }
    const summaryParts = [
      info.chip && `Chip: ${info.chip}`,
      info.flashSize && `Flash: ${info.flashSize}`,
      info.mac && `MAC: ${info.mac}`,
      info.vendorId && `VID:PID ${info.vendorId}:${info.productId || '----'}`,
      info.manufacturer && `Maker: ${info.manufacturer}`,
      info.description && info.description,
      info.note && info.note,
    ].filter(Boolean);
    addOutputLog(`[Board Info · ${info.port}] ${summaryParts.join(' | ')}`);
    notificationService.info(
      `Board Info (${info.port})`,
      summaryParts.join(' · ') || 'Connected USB serial adapter'
    );
  };

  const handleUploadSslCerts = async () => {
    const res = await platformioService.uploadSslCert();
    if (res?.canceled) return;
    if (res?.success) {
      notificationService.success(`Copied SSL root certificate to ${res.targetPath}`);
    } else {
      notificationService.error(res?.error || 'Failed to add SSL root certificate');
    }
  };

  const handleBurnBootloader = async () => {
    setActiveTab('build');
    setBottomPanelVisible(true);
    notificationService.info(`Programming bootloader for ${boardConfig.board || boardConfig.environment || 'project'}...`);
    const res = await platformioService.burnBootloader(
      boardConfig.environment || undefined,
      activePort || undefined,
      boardConfig.uploadProtocol
    );
    if (res?.success) {
      notificationService.success('Bootloader programming complete');
    } else {
      notificationService.error(res?.error || 'Bootloader programming failed');
    }
  };

  const handleExportCompiledBinary = React.useCallback(async () => {
    notificationService.info('Compiling firmware before binary export...');
    await startBuild();
    if (useProjectStore.getState().buildProgress.status !== 'success') {
      notificationService.error('Fix build errors before exporting binary.');
      return;
    }
    const res = await platformioService.exportBinary(boardConfig.environment || 'esp32dev');
    if (res?.canceled) return;
    if (res?.success) {
      notificationService.success(
        `Exported ${res.files?.length || 1} binary file(s) to ${res.exportDir}`
      );
    } else {
      notificationService.error(res?.error || 'Could not export compiled binary');
    }
  }, [boardConfig.environment, startBuild]);

  React.useEffect(() => {
    const onExportBinary = () => {
      void handleExportCompiledBinary();
    };
    window.addEventListener('turbo:export-binary', onExportBinary);
    return () => window.removeEventListener('turbo:export-binary', onExportBinary);
  }, [handleExportCompiledBinary]);

  const handleShowProjectFolder = async () => {
    const res = await platformioService.showProjectFolder();
    if (!res?.success) {
      notificationService.error(res?.error || 'Could not open project folder');
    }
  };

  const handleAddFile = async () => {
    const res = await platformioService.addExistingFile();
    if (res?.canceled) return;
    if (res?.success && res.relativePath) {
      await loadFileTree();
      await openFileFromDisk(res.relativePath, { workspacePath: projectPath });
      notificationService.success(`Added ${res.fileName || res.relativePath} to project`);
    } else {
      notificationService.error(res?.error || 'Could not add file to project');
    }
  };

  const handleInsertInclude = (header: string, label: string) => {
    if (!activeFilePath) {
      notificationService.warning('Open a source file to insert #include.');
      return;
    }
    window.dispatchEvent(new CustomEvent('editor:action', { detail: { action: 'insert-include', header } }));
    notificationService.success(`Added #include <${header}> (${label})`);
  };

  const installedIncludeItems: MenuItemConfig[] = libraries
    .filter((lib) => lib.isInstalled)
    .map((lib) => {
      const header = resolveLibraryHeader(lib);
      return {
        label: lib.name,
        hint: header,
        action: () => handleInsertInclude(header, lib.name),
      };
    });

  const firmwareMenuItems: MenuItemConfig[] = [
    {
      label: 'Verify / Compile',
      shortcut: 'Ctrl+R',
      action: () => void startBuild(),
    },
    {
      label: 'Upload',
      shortcut: 'Ctrl+U',
      action: () => void startUpload(),
    },
    {
      label: 'Configure and Upload...',
      action: () => setConfigureUploadModalOpen(true),
    },
    {
      label: 'Upload Using Programmer',
      shortcut: 'Ctrl+Shift+U',
      action: () => void startUpload({ useProgrammer: true }),
    },
    {
      label: 'Clear Project Cache Memory',
      action: async () => {
        const res = await cleanBuild();
        if (res.success) {
          notificationService.success(
            `Cleared project cache memory (${(res.freedBytes || 0) > 0 ? `${res.formattedSize} freed` : 'already clean'})`
          );
        } else {
          notificationService.error(res.error || 'Failed to clear project cache memory');
        }
      },
    },
    { isSeparator: true },
    {
      label: 'Export Compiled Binary...',
      shortcut: 'Ctrl+Alt+S',
      action: () => void handleExportCompiledBinary(),
    },
    {
      label: 'Optimize for Debugging',
      checked: Boolean(boardConfig.optimizeForDebugging),
      hint: boardConfig.optimizeForDebugging ? 'Debug (-Og -g3)' : 'Release',
      action: () => {
        const next = !boardConfig.optimizeForDebugging;
        setBoardConfig({ optimizeForDebugging: next });
        notificationService.info(
          next
            ? 'Optimize for Debugging enabled (-Og -g3 debug build)'
            : 'Optimize for Debugging disabled (standard optimization)'
        );
      },
    },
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
    { isSeparator: true },
    {
      label: 'Show Firmware Folder',
      shortcut: 'Ctrl+Alt+K',
      action: () => void handleShowProjectFolder(),
    },
    {
      label: 'Include Library',
      children: [
        ...(installedIncludeItems.length > 0
          ? [
              ...installedIncludeItems,
              { isSeparator: true } as MenuItemConfig,
            ]
          : []),
        ...STANDARD_ARDUINO_LIBRARIES.map((lib) => ({
          label: lib.name,
          hint: lib.header,
          action: () => handleInsertInclude(lib.header, lib.name),
        })),
      ],
    },
    {
      label: 'Add File...',
      action: () => void handleAddFile(),
    },
  ];

  const toolsMenuItems: MenuItemConfig[] = [
    { label: 'Auto Format', shortcut: 'Ctrl+T', action: handleAutoFormat },
    {
      label: 'Auto Save Mode',
      checked: autoSave,
      hint: autoSave ? `Active (${autoSaveDelayMs} ms)` : 'Inactive',
      children: [
        {
          label: 'Activate (On — Default)',
          checked: autoSave,
          action: () => {
            setAutoSave(true);
            notificationService.success(`Auto Save Mode activated (${autoSaveDelayMs} ms delay)`);
          },
        },
        {
          label: 'Deactivate (Off)',
          checked: !autoSave,
          action: () => {
            setAutoSave(false);
            notificationService.info('Auto Save Mode deactivated (manual save with Ctrl+S)');
          },
        },
        { isSeparator: true },
        ...[
          { label: 'Delay: 500 ms (Immediate)', value: 500 },
          { label: 'Delay: 1200 ms (Default)', value: 1200 },
          { label: 'Delay: 2500 ms (Balanced)', value: 2500 },
          { label: 'Delay: 5000 ms (Low disk writes)', value: 5000 },
        ].map((preset) => ({
          label: preset.label,
          checked: autoSaveDelayMs === preset.value,
          disabled: !autoSave,
          action: () => {
            setAutoSaveDelayMs(preset.value);
            notificationService.info(`Auto Save delay set to ${preset.value} ms`);
          },
        })),
        { isSeparator: true },
        {
          label: 'Configure in Settings...',
          action: () => setSettingsModalOpen(true),
        },
      ],
    },
    { label: 'Archive Sketch...', action: () => void handleArchiveSketch() },
    {
      label: 'Manage Libraries...',
      action: () => {
        setActiveView('libraries');
        setSidebarVisible(true);
      },
    },
    {
      label: 'Serial Monitor',
      action: () => {
        setActiveTab('serial');
        setBottomPanelVisible(true);
      },
    },
    {
      label: 'Serial Plotter',
      action: () => {
        setActiveTab('plotter');
        setBottomPanelVisible(true);
      },
    },
    {
      label: 'Firmware Updater / Configure...',
      action: () => {
        setConfigureUploadModalOpen(true);
      },
    },
    { label: 'Upload SSL Root Certificates...', action: () => void handleUploadSslCerts() },
    { isSeparator: true },
    {
      label: 'Board',
      hint: boardConfig.board || 'No board',
      children: [
        ...BOARD_DEFINITIONS.map((b) => ({
          label: b.name,
          checked: boardConfig.board === b.name,
          action: () => {
            const boardDefaults = getBoardToolDefaults(b.env);
            setBoardConfig({
              board: b.name,
              platform: b.platform,
              framework: b.framework,
              environment: b.env,
              ...boardDefaults,
            });
            notificationService.success(`Switched target board to ${b.name}`);
          },
        })),
        { isSeparator: true },
        {
          label: 'Open Board Manager...',
          action: () => {
            setActiveView('boards');
            setSidebarVisible(true);
          },
        },
      ],
    },
    {
      label: 'Port',
      hint: activePort || 'Auto',
      children: [
        ...(availablePorts.length > 0
          ? availablePorts.map((p) => ({
              label: `${p.port}${p.description ? ` (${p.description})` : ''}`,
              checked: activePort === p.port,
              action: () => {
                const { restoredBoard } = selectPortWithBoardRestore(p.port);
                if (restoredBoard) {
                  notificationService.info(`Port ${p.port} · Auto-selected ${restoredBoard}`);
                } else {
                  notificationService.info(`Selected port ${p.port}`);
                }
              },
            }))
          : [{ label: 'No serial ports detected', disabled: true }]),
        { isSeparator: true },
        {
          label: 'Rescan Ports',
          action: async () => {
            const ports = await scanPorts();
            notificationService.info(`Detected ${ports.length} serial port${ports.length === 1 ? '' : 's'}`);
          },
        },
      ],
    },
    {
      label: 'Reload Board Data',
      action: async () => {
        const ports = await scanPorts();
        await Promise.all([
          loadLibraries(),
          loadFileTree(),
          useDebugStore.getState().refreshCapabilities(),
          useToolchainStore.getState().checkToolchain(),
          useToolchainStore.getState().scanUsbHardware(),
        ]);
        notificationService.success(`Reloaded board & library data (${ports.length} port${ports.length === 1 ? '' : 's'})`);
      },
    },
    { label: 'Environment & Driver Setup...', action: () => setSetupModalOpen(true) },
    { label: 'Get Board Info', action: () => void handleGetBoardInfo() },
    ...(isEsp32BoardConfig(boardConfig)
      ? [
          { isSeparator: true } as MenuItemConfig,
          makeToolOptionSubmenu('CPU Frequency', 'cpuFreq', CPU_FREQ_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.cpuFreq),
          makeToolOptionSubmenu('Core Debug Level', 'coreDebugLevel', CORE_DEBUG_LEVEL_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.coreDebugLevel),
          makeToolOptionSubmenu('Events Run On', 'eventsRunOn', CORE_AFFINITY_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.eventsRunOn),
          makeToolOptionSubmenu('Arduino Runs On', 'arduinoRunsOn', CORE_AFFINITY_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.arduinoRunsOn),
          makeToolOptionSubmenu('Flash Frequency', 'flashFreq', FLASH_FREQ_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.flashFreq),
          makeToolOptionSubmenu('Flash Mode', 'flashMode', FLASH_MODE_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.flashMode),
          makeToolOptionSubmenu('Flash Size', 'flashSize', FLASH_SIZE_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.flashSize),
          makeToolOptionSubmenu(
            'Erase All Flash Before Sketch Upload',
            'eraseAllFlash',
            ERASE_FLASH_OPTIONS,
            DEFAULT_ESP32_TOOL_OPTIONS.eraseAllFlash
          ),
          makeToolOptionSubmenu('Partition Scheme', 'partitionScheme', PARTITION_SCHEME_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.partitionScheme),
          makeToolOptionSubmenu('PSRAM', 'psram', PSRAM_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.psram),
          makeToolOptionSubmenu('JTAG Adapter', 'jtagAdapter', JTAG_ADAPTER_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.jtagAdapter),
          makeToolOptionSubmenu('Zigbee Mode', 'zigbeeMode', ZIGBEE_MODE_OPTIONS, DEFAULT_ESP32_TOOL_OPTIONS.zigbeeMode),
        ]
      : []),
    { isSeparator: true },
    {
      label: 'Upload Speed',
      hint: String(boardConfig.uploadSpeed || 921600),
      children: UPLOAD_SPEED_OPTIONS.map((spd) => ({
        label: `${spd} baud`,
        checked: boardConfig.uploadSpeed === spd,
        action: () => {
          setBoardConfig({ uploadSpeed: spd });
          notificationService.info(`Upload Speed: ${spd} baud`);
        },
      })),
    },
    {
      label: 'Programmer',
      hint: boardConfig.uploadProtocol || 'esptool',
      children: PROGRAMMER_OPTIONS.map((prog) => ({
        label: prog.label,
        checked: boardConfig.uploadProtocol === prog.value,
        action: () => {
          setBoardConfig({ uploadProtocol: prog.value });
          notificationService.info(`Programmer: ${prog.label}`);
        },
      })),
    },
    { label: 'Burn Bootloader', action: () => void handleBurnBootloader() },
    { isSeparator: true },
    {
      label: 'FreeRTOS Dual-Core Studio',
      action: () => {
        setActiveView('rtos');
        setSidebarVisible(true);
      },
    },
  ];

  const helpMenuItems: MenuItemConfig[] = [
    { label: 'Command Palette & Shortcuts...', shortcut: 'Ctrl+Shift+P', action: () => setCommandPaletteOpen(true) },
    { label: 'About Turbo IDE', action: () => setAboutModalOpen(true) },
  ];

  const isDebugRunning = debugStatus === 'paused' || debugStatus === 'running';

  return (
    <header className="titlebar-shell">
      {/* Left: Redesigned Brand Mark & Streamlined Menu */}
      <div className="titlebar-brand">
        <div className="titlebar-logo-lockup" title="Turbo IDE">
          <TurboIdeLogo size={22} title="Turbo IDE" />
          <span className="titlebar-brand-name">Turbo</span>
        </div>

        <nav className="titlebar-menu-nav" aria-label="Main Menu">
          <DropdownMenu label="File" items={fileMenuItems} />
          <DropdownMenu label="Edit" items={editMenuItems} />
          <DropdownMenu label="View" items={viewMenuItems} />
          <DropdownMenu label="Git" items={gitMenuItems} />
          <DropdownMenu label="Firmware" items={firmwareMenuItems} />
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
        <span className="command-center-project">{projectPath ? projectName : 'Fresh Workspace'}</span>
        {isBuilding || isUploading ? (
          <span className="command-center-env is-active">
            {buildProgress.percentage}% · {isUploading ? 'Flashing' : 'Building'}
          </span>
        ) : (
          <span className="command-center-env">{boardConfig.environment || 'no board'}</span>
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
            onClick={() => void startBuild()}
            disabled={isBuilding || isUploading}
            title="Verify / Compile (Ctrl+R / Ctrl+Shift+B)"
            className="titlebar-primary-btn"
          >
            {isBuilding ? <Loader2 size={13.5} className="animate-spin" /> : <Check size={13.5} strokeWidth={2.5} />}
            <span>{isBuilding ? 'Compiling' : 'Verify'}</span>
          </button>

          <button
            type="button"
            onClick={() => void startUpload()}
            disabled={isBuilding || isUploading}
            title="Upload Firmware (Ctrl+U)"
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
            <Bug size={13.5} style={{ color: isDebugRunning ? 'var(--warning)' : 'var(--warning)' }} />
            <span>Debug</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const res = await cleanBuild();
              if (res.success) {
                notificationService.success(
                  `Cleared project cache (${(res.freedBytes || 0) > 0 ? `${res.formattedSize} freed` : 'already clean'})`
                );
              } else {
                notificationService.error(res.error || 'Open a project first to clear cache memory');
              }
            }}
            disabled={isBuilding || isUploading || !projectPath}
            title="Clear Project Cache Memory (.pio build, ninja & metadata cache)"
            aria-label="Clear Cache"
            className="titlebar-secondary-btn"
          >
            <Trash2 size={13.5} style={{ color: 'var(--text-secondary)' }} />
            <span>Clear Cache</span>
          </button>
        </div>

        {/* Quick Terminal & Serial Dock (Board & RTOS live in StatusBar / ActivityBar) */}
        <div className="titlebar-tools-dock" role="group" aria-label="Quick Panels">
          <button
            type="button"
            onClick={() => {
              if (bottomPanelVisible && activeTab === 'terminal') {
                setBottomPanelVisible(false);
              } else {
                setActiveTab('terminal');
                setBottomPanelVisible(true);
              }
            }}
            title="Toggle Windows Terminal (Ctrl+`)"
            className={`titlebar-dock-btn ${bottomPanelVisible && activeTab === 'terminal' ? 'is-active' : ''}`}
          >
            <Terminal size={13.5} />
            <span>Term</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (bottomPanelVisible && activeTab === 'serial') {
                setBottomPanelVisible(false);
              } else {
                setActiveTab('serial');
                setBottomPanelVisible(true);
              }
            }}
            title={
              connection.isConnected
                ? `Toggle Serial Monitor (${connection.port || 'port'})`
                : 'Toggle Serial Monitor'
            }
            className={`titlebar-dock-btn ${bottomPanelVisible && activeTab === 'serial' ? 'is-active' : ''}`}
          >
            {connection.isConnected && <span className="board-chip-dot is-live" />}
            <Radio size={13.5} />
            <span>Serial</span>
          </button>
        </div>

        {/* Layout Toggles */}
        <div className="titlebar-layout-toggles">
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
