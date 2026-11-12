import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { usePanelStore } from '../stores/panelStore';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';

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
  const { startBuild, startUpload } = useProjectStore();
  const { setActiveTab } = usePanelStore();

  // Keyboard shortcut listener for workbench commands
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+Shift+P -> Command Palette
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      }
      // Ctrl+B -> Toggle Sidebar
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && !e.shiftKey) {
        e.preventDefault();
        toggleSidebar();
      }
      // Ctrl+` -> Toggle Terminal / Panel
      else if ((e.ctrlKey || e.metaKey) && e.key === '`') {
        e.preventDefault();
        setActiveTab('terminal');
        toggleBottomPanel();
      }
      // Ctrl+S -> Save
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !e.shiftKey) {
        e.preventDefault();
        if (activeFilePath) saveFile(activeFilePath);
      }
      // Ctrl+Shift+S -> Save All
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveAll();
      }
      // Ctrl+Shift+B or Ctrl+R (Arduino IDE Verify / Compile)
      else if ((e.ctrlKey || e.metaKey) && ((e.shiftKey && e.key.toLowerCase() === 'b') || (!e.shiftKey && e.key.toLowerCase() === 'r'))) {
        e.preventDefault();
        setActiveTab('build');
        setBottomPanelVisible(true);
        startBuild();
      }
      // Ctrl+Shift+U or Ctrl+U (Arduino IDE Upload)
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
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
