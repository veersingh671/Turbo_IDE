import { create } from 'zustand';
import { ActivityView } from '../types/workbench';

interface AppStore {
  activeView: ActivityView;
  sidebarVisible: boolean;
  bottomPanelVisible: boolean;
  bottomPanelMaximized: boolean;
  commandPaletteOpen: boolean;
  newProjectModalOpen: boolean;
  gitModalOpen: boolean;
  gitModalMode: 'clone' | 'connect';
  aboutModalOpen: boolean;
  settingsModalOpen: boolean;
  inoConverterModalOpen: boolean;
  configureUploadModalOpen: boolean;
  setupModalOpen: boolean;
  closeConfirmModalOpen: boolean;
  inoConverterInitialPath?: string;
  setActiveView: (view: ActivityView) => void;
  toggleSidebar: () => void;
  setSidebarVisible: (visible: boolean) => void;
  toggleBottomPanel: () => void;
  setBottomPanelVisible: (visible: boolean) => void;
  toggleBottomPanelMaximized: () => void;
  setBottomPanelMaximized: (maximized: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setNewProjectModalOpen: (open: boolean) => void;
  setGitModalOpen: (open: boolean, mode?: 'clone' | 'connect') => void;
  setAboutModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setInoConverterModalOpen: (open: boolean, initialPath?: string) => void;
  setConfigureUploadModalOpen: (open: boolean) => void;
  setSetupModalOpen: (open: boolean) => void;
  setCloseConfirmModalOpen: (open: boolean) => void;
}

export const useAppStore = create<AppStore>((set) => ({
  activeView: 'explorer',
  sidebarVisible: false,
  bottomPanelVisible: false,
  bottomPanelMaximized: false,
  commandPaletteOpen: false,
  newProjectModalOpen: false,
  gitModalOpen: false,
  gitModalMode: 'clone',
  aboutModalOpen: false,
  settingsModalOpen: false,
  inoConverterModalOpen: false,
  configureUploadModalOpen: false,
  setupModalOpen: false,
  closeConfirmModalOpen: false,
  inoConverterInitialPath: undefined,

  setActiveView: (view) =>
    set((state) => {
      // If clicking the currently active view, toggle the sidebar
      if (state.activeView === view && state.sidebarVisible) {
        return { sidebarVisible: false };
      }
      return { activeView: view, sidebarVisible: true };
    }),

  toggleSidebar: () => set((state) => ({ sidebarVisible: !state.sidebarVisible })),
  setSidebarVisible: (visible) => set({ sidebarVisible: visible }),
  toggleBottomPanel: () =>
    set((state) => ({
      bottomPanelVisible: !state.bottomPanelVisible,
      ...(state.bottomPanelVisible ? { bottomPanelMaximized: false } : {}),
    })),
  setBottomPanelVisible: (visible) =>
    set((state) => ({
      bottomPanelVisible: visible,
      ...(!visible ? { bottomPanelMaximized: false } : {}),
    })),
  toggleBottomPanelMaximized: () =>
    set((state) => ({
      bottomPanelVisible: true,
      bottomPanelMaximized: !state.bottomPanelMaximized,
    })),
  setBottomPanelMaximized: (maximized) => set({ bottomPanelMaximized: maximized }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setNewProjectModalOpen: (open) => set({ newProjectModalOpen: open }),
  setGitModalOpen: (open, mode = 'clone') => set({ gitModalOpen: open, gitModalMode: mode }),
  setAboutModalOpen: (open) => set({ aboutModalOpen: open }),
  setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
  setInoConverterModalOpen: (open, initialPath) =>
    set({ inoConverterModalOpen: open, inoConverterInitialPath: initialPath }),
  setConfigureUploadModalOpen: (open) => set({ configureUploadModalOpen: open }),
  setSetupModalOpen: (open) => set({ setupModalOpen: open }),
  setCloseConfirmModalOpen: (open) => set({ closeConfirmModalOpen: open }),
}));
