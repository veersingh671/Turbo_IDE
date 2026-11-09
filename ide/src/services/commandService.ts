import { CommandItem } from '../types/workbench';
import { useProjectStore } from '../stores/projectStore';
import { usePanelStore } from '../stores/panelStore';
import { useAppStore } from '../stores/appStore';
import { useSettingsStore } from '../stores/settingsStore';
import { notificationService } from './notificationService';

export const getCommandRegistry = (): CommandItem[] => {
  const project = useProjectStore.getState();
  const panel = usePanelStore.getState();
  const app = useAppStore.getState();
  const settings = useSettingsStore.getState();

  return [
    {
      id: 'build.project',
      title: 'Build Project (PlatformIO)',
      category: 'Build',
      shortcut: 'Ctrl+Shift+B',
      action: async () => {
        panel.setActiveTab('build');
        app.setBottomPanelVisible(true);
        notificationService.info('Starting build for ' + project.boardConfig.environment + '...');
        await project.startBuild();
        notificationService.success('Build completed successfully!');
      },
    },
    {
      id: 'upload.firmware',
      title: 'Upload Firmware to Target Board',
      category: 'Upload',
      shortcut: 'Ctrl+Shift+U',
      action: async () => {
        panel.setActiveTab('build');
        app.setBottomPanelVisible(true);
        notificationService.info('Uploading firmware to ' + project.boardConfig.port + '...');
        await project.startUpload();
        notificationService.success('Firmware flashed successfully!');
      },
    },
    {
      id: 'build.clean',
      title: 'Clean Build Cache (.pio)',
      category: 'Build',
      action: async () => {
        panel.setActiveTab('output');
        await project.cleanBuild();
        notificationService.info('PlatformIO build artifacts cleaned.');
      },
    },
    {
      id: 'panel.serial_monitor',
      title: 'Open Serial Monitor',
      category: 'View',
      action: () => {
        panel.setActiveTab('serial');
        app.setBottomPanelVisible(true);
      },
    },
    {
      id: 'panel.serial_plotter',
      title: 'Open Real-time Serial Plotter',
      category: 'View',
      action: () => {
        panel.setActiveTab('plotter');
        app.setBottomPanelVisible(true);
      },
    },
    {
      id: 'panel.terminal',
      title: 'Toggle Terminal',
      category: 'Terminal',
      shortcut: 'Ctrl+`',
      action: () => {
        panel.setActiveTab('terminal');
        app.toggleBottomPanel();
      },
    },
    {
      id: 'view.board_manager',
      title: 'Board Configuration & Environments',
      category: 'View',
      action: () => {
        app.setActiveView('boards');
        app.setSidebarVisible(true);
      },
    },
    {
      id: 'view.library_manager',
      title: 'PlatformIO Library Manager',
      category: 'View',
      action: () => {
        app.setActiveView('libraries');
        app.setSidebarVisible(true);
      },
    },
    {
      id: 'theme.toggle',
      title: 'Toggle Color Theme (Dark/Light)',
      category: 'Preferences',
      action: () => {
        const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
        settings.setTheme(nextTheme);
        notificationService.info(`Switched to ${nextTheme === 'dark' ? 'Dark Modern' : 'Light Modern'} theme`);
      },
    },
    {
      id: 'app.settings',
      title: 'Open IDE Settings',
      category: 'Preferences',
      shortcut: 'Ctrl+,',
      action: () => {
        app.setSettingsModalOpen(true);
      },
    },
    {
      id: 'app.about',
      title: 'About Embedded Systems IDE',
      category: 'Help',
      action: () => {
        app.setAboutModalOpen(true);
      },
    },
  ];
};
