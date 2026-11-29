import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { usePanelStore } from '../stores/panelStore';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { useSettingsStore } from '../stores/settingsStore';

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
