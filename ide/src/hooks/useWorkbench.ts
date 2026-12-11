import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { usePanelStore } from '../stores/panelStore';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useDebugStore } from '../stores/debugStore';

export const useWorkbench = () => {
  const {
    activeView,
    sidebarVisible,
    bottomPanelVisible,
    commandPaletteOpen,
    setActiveView,
    toggleSidebar,
    setSidebarVisible,
    toggleBottomPanel,
    setBottomPanelVisible,
    setCommandPaletteOpen,
  } = useAppStore();

  const { activeFilePath, saveFile, saveAll } = useEditorStore();
  const { uiFontSize, setUiFontSize, uiZoomLevel, setUiZoom, editorFontSize, setEditorFontSize, resetFontSizes } = useSettingsStore();
  const { startBuild, startUpload } = useProjectStore();
  const { setActiveTab } = usePanelStore();

  // Keyboard shortcut listener for workbench commands
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const ide = (window as any).ideBackend;
      const commandKey = e.ctrlKey || e.metaKey;

      // Font & zoom controls: adjust the interface and Monaco editor together.
      if (commandKey && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        ide?.windowMaximize?.();
      }
      else if (commandKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setUiFontSize(uiFontSize + 1);
        setEditorFontSize(editorFontSize + 1);
        setUiZoom(uiZoomLevel + 0.08);
      }
      else if (commandKey && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        setUiFontSize(uiFontSize - 1);
        setEditorFontSize(editorFontSize - 1);
        setUiZoom(uiZoomLevel - 0.08);
      }
      else if (commandKey && e.key === '0') {
        e.preventDefault();
        resetFontSizes();
      }
      // Ctrl+Shift+P -> Command Palette
      else if (commandKey && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
      // Ctrl+B -> Toggle Sidebar
      else if (commandKey && e.key.toLowerCase() === 'b' && !e.shiftKey) {
        e.preventDefault();
        toggleSidebar();
      }
      // Ctrl+` -> Toggle Terminal / Panel
      else if (commandKey && e.key === '`') {
        e.preventDefault();
        setActiveTab('terminal');
        toggleBottomPanel();
      }
      // Ctrl+S -> Save
      else if (commandKey && e.key.toLowerCase() === 's' && !e.shiftKey) {
        e.preventDefault();
        if (activeFilePath) saveFile(activeFilePath);
      }
      // Ctrl+Shift+S -> Save All
      else if (commandKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveAll();
      }
      // Ctrl+Shift+B or Ctrl+R (Arduino IDE Verify / Compile)
      else if (commandKey && ((e.shiftKey && e.key.toLowerCase() === 'b') || (!e.shiftKey && e.key.toLowerCase() === 'r'))) {
        e.preventDefault();
        setActiveTab('build');
        setBottomPanelVisible(true);
        startBuild();
      }
      // Ctrl+Shift+U or Ctrl+U (Arduino IDE Upload)
      else if (commandKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setActiveTab('build');
        setBottomPanelVisible(true);
        startUpload();
      }
      // Ctrl+Shift+D -> Open Run and Debug sidebar view
      else if (commandKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setActiveView('debug');
        setSidebarVisible(true);
      }
      // F5 / Shift+F5 / Ctrl+Shift+F5 -> Start / Continue / Stop / Restart Debugging
      else if (e.key === 'F5') {
        e.preventDefault();
        const dbg = useDebugStore.getState();
        if (commandKey && e.shiftKey) {
          void dbg.restartDebugging();
        } else if (e.shiftKey) {
          void dbg.stopDebugging();
        } else if (dbg.status === 'paused') {
          dbg.continueExecution();
        } else if (dbg.status === 'idle' || dbg.status === 'stopped' || dbg.status === 'error') {
          void dbg.startDebugging();
        }
      }
      // F6 -> Pause Debugging
      else if (e.key === 'F6') {
        e.preventDefault();
        useDebugStore.getState().pauseExecution();
      }
      // F9 -> Toggle Breakpoint at current editor cursor line
      else if (e.key === 'F9') {
        e.preventDefault();
        const editor = useEditorStore.getState();
        if (editor.activeFilePath && editor.cursorPosition.lineNumber) {
          useDebugStore.getState().toggleBreakpoint(editor.activeFilePath, editor.cursorPosition.lineNumber);
        }
      }
      // F10 -> Step Over
      else if (e.key === 'F10') {
        e.preventDefault();
        useDebugStore.getState().stepOver();
      }
      // F11 / Shift+F11 -> Step Into / Step Out
      else if (e.key === 'F11') {
        e.preventDefault();
        if (e.shiftKey) {
          useDebugStore.getState().stepOut();
        } else {
          useDebugStore.getState().stepInto();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    commandPaletteOpen,
    activeFilePath,
    setCommandPaletteOpen,
    toggleSidebar,
    toggleBottomPanel,
    setActiveTab,
    setBottomPanelVisible,
    saveFile,
    saveAll,
    startBuild,
    startUpload,
    uiFontSize,
    setUiFontSize,
    uiZoomLevel,
    setUiZoom,
    editorFontSize,
    setEditorFontSize,
    resetFontSizes,
  ]);

  return {
    activeView,
    sidebarVisible,
    bottomPanelVisible,
    commandPaletteOpen,
    setActiveView,
    toggleSidebar,
    setSidebarVisible,
    toggleBottomPanel,
    setBottomPanelVisible,
    setCommandPaletteOpen,
  };
};
