import { CommandItem } from '../types/workbench';
import { useProjectStore } from '../stores/projectStore';
import { usePanelStore } from '../stores/panelStore';
import { useAppStore } from '../stores/appStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useGitStore } from '../stores/gitStore';
import { useRTOSStore } from '../stores/rtosStore';
import { notificationService } from './notificationService';

export const getCommandRegistry = (): CommandItem[] => {
  const project = useProjectStore.getState();
  const panel = usePanelStore.getState();
  const app = useAppStore.getState();
  const settings = useSettingsStore.getState();
  const git = useGitStore.getState();
  const rtos = useRTOSStore.getState();

  return [
    {
      id: 'project.convert_ino',
      title: 'Convert Arduino .ino Sketch into Project & Setup Libraries',
      category: 'Arduino',
      action: () => {
        app.setInoConverterModalOpen(true);
      },
    },
    {
      id: 'build.project',
      title: 'Build Project (AetherForge Compiler)',
      category: 'Build',
      shortcut: 'Ctrl+Shift+B',
      action: async () => {
        panel.setActiveTab('build');
        app.setBottomPanelVisible(true);
        notificationService.info('Starting AetherForge build for ' + project.boardConfig.environment + '...');
        await project.startBuild();
        notificationService.success('AetherForge compilation completed successfully!');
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
      title: 'Clean Build Cache & Artifacts',
      category: 'Build',
      action: async () => {
        panel.setActiveTab('output');
        await project.cleanBuild();
        notificationService.info('AetherForge build cache and artifacts cleaned.');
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
      title: 'Aether Hardware Library Manager',
      category: 'View',
      action: () => {
        app.setActiveView('libraries');
        app.setSidebarVisible(true);
      },
    },
    {
      id: 'ai.claude',
      title: 'Launch Claude Code AI in Terminal',
      category: 'AI Assistant',
      action: () => {
        panel.setActiveTab('terminal');
        app.setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'claude\r\n');
        }
      },
    },
    {
      id: 'ai.copilot',
      title: 'Launch GitHub Copilot CLI in Terminal',
      category: 'AI Assistant',
      action: () => {
        panel.setActiveTab('terminal');
        app.setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'copilot\r\n');
        }
      },
    },
    {
      id: 'ai.antigravity',
      title: 'Launch Antigravity Agentic CLI in Terminal',
      category: 'AI Assistant',
      action: () => {
        panel.setActiveTab('terminal');
        app.setBottomPanelVisible(true);
        if (window.ideBackend?.terminal?.write) {
          window.ideBackend.terminal.write('term-1', 'antigravity\r\n');
        }
      },
    },
    {
      id: 'theme.toggle',
      title: 'Toggle Color Theme (Dark/Light)',
      category: 'Preferences',
      action: () => {
        const nextTheme = settings.theme === 'dark' ? 'darcula' : settings.theme === 'darcula' ? 'light' : 'dark';
        settings.setTheme(nextTheme);
        notificationService.info(`Switched to ${nextTheme === 'darcula' ? 'Darcula' : nextTheme === 'dark' ? 'Dark Modern' : 'Light Modern'} theme`);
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
    // Git & GitHub Automation Commands
    {
      id: 'git.focus',
      title: 'Source Control: Focus on Git View',
      category: 'Git',
      shortcut: 'Ctrl+Shift+G',
      action: () => {
        app.setActiveView('git');
        app.setSidebarVisible(true);
      },
    },
    {
      id: 'git.clone',
      title: 'Git: Clone Repository from GitHub...',
      category: 'Git',
      action: () => {
        app.setGitModalOpen(true, 'clone');
      },
    },
    {
      id: 'git.connect',
      title: 'Git: Connect Remote GitHub Link...',
      category: 'Git',
      action: () => {
        app.setGitModalOpen(true, 'connect');
      },
    },
    {
      id: 'git.push',
      title: 'Git: Push Commits to Remote Origin',
      category: 'Git',
      action: async () => {
        await git.push();
      },
    },
    {
      id: 'git.pull',
      title: 'Git: Pull Changes from Remote Origin',
      category: 'Git',
      action: async () => {
        await git.pull();
      },
    },
    {
      id: 'git.fetch',
      title: 'Git: Fetch Latest References',
      category: 'Git',
      action: async () => {
        await git.fetch();
      },
    },
    {
      id: 'git.open_github',
      title: 'GitHub: Open Repository in Browser',
      category: 'Git',
      action: () => {
        if (git.remoteUrl) {
          window.open(git.remoteUrl.replace(/\.git$/i, ''), '_blank');
        } else {
          app.setGitModalOpen(true, 'connect');
        }
      },
    },
    // FreeRTOS Dual-Core Studio Commands
    {
      id: 'rtos.studio',
      title: 'FreeRTOS: Open Dual-Core Task Studio (Core 0 / Core 1)',
      category: 'RTOS',
      shortcut: 'Ctrl+Shift+R',
      action: () => {
        app.setActiveView('rtos');
        app.setSidebarVisible(true);
      },
    },
    {
      id: 'rtos.new_task',
      title: 'FreeRTOS: Configure & Pin New Dual-Core Task...',
      category: 'RTOS',
      action: () => {
        app.setActiveView('rtos');
        app.setSidebarVisible(true);
        rtos.setTaskModalOpen(true, null);
      },
    },
    {
      id: 'rtos.export_code',
      title: 'FreeRTOS: View & Export Generated Dual-Core C++ Code',
      category: 'RTOS',
      action: () => {
        app.setActiveView('rtos');
        app.setSidebarVisible(true);
        rtos.setCodeExportModalOpen(true);
      },
    },
  ];
};
