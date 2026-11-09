import { create } from 'zustand';
import { ActivityView } from '../types/workbench';

interface AppStore {
  activeView: ActivityView;
  sidebarVisible: boolean;
  bottomPanelVisible: boolean;
  commandPaletteOpen: boolean;
  newProjectModalOpen: boolean;
  aboutModalOpen: boolean;
  settingsModalOpen: boolean;
  setActiveView: (view: ActivityView) => void;
  toggleSidebar: () => void;
  setSidebarVisible: (visible: boolean) => void;
  toggleBottomPanel: () => void;
  setBottomPanelVisible: (visible: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setNewProjectModalOpen: (open: boolean) => void;
  setAboutModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
}

export const useAppStore = create<AppStore>((set) => ({
  activeView: 'explorer',
  sidebarVisible: true,
  bottomPanelVisible: true,
  commandPaletteOpen: false,
  newProjectModalOpen: false,
  aboutModalOpen: false,
  settingsModalOpen: false,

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
  toggleBottomPanel: () => set((state) => ({ bottomPanelVisible: !state.bottomPanelVisible })),
  setBottomPanelVisible: (visible) => set({ bottomPanelVisible: visible }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setNewProjectModalOpen: (open) => set({ newProjectModalOpen: open }),
  setAboutModalOpen: (open) => set({ aboutModalOpen: open }),
  setSettingsModalOpen: (open) => set({ settingsModalOpen: open }),
}));
