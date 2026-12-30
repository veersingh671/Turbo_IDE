import { CommandItem } from '../types/workbench';
import { useProjectStore } from '../stores/projectStore';
import { usePanelStore } from '../stores/panelStore';
import { useAppStore } from '../stores/appStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useGitStore } from '../stores/gitStore';
import { useRTOSStore } from '../stores/rtosStore';
import { useDebugStore } from '../stores/debugStore';
import { useEditorStore } from '../stores/editorStore';
import { notificationService } from './notificationService';
import { THEME_DEFINITIONS, getThemeDefinition } from '../themes/themeRegistry';
import { CODE_FONT_DEFINITIONS, UI_FONT_DEFINITIONS } from '../themes/fontRegistry';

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
      title: 'Build Project (Turbo IDE Compiler)',
      category: 'Build',
      shortcut: 'Ctrl+Shift+B',
      action: async () => {
        notificationService.info('Starting Turbo IDE build for ' + (project.boardConfig.environment || 'target') + '...');
        await project.startBuild();
        const status = useProjectStore.getState().buildProgress.status;
        if (status === 'success') {
          notificationService.success('Turbo IDE compilation completed successfully!');
        } else if (status === 'failed') {
          notificationService.error('Turbo IDE build failed. Check Problems or Build Monitor.');
        }
      },
    },
    {
      id: 'upload.firmware',
      title: 'Upload Firmware to Target Board',
      category: 'Upload',
      shortcut: 'Ctrl+Shift+U',
      action: async () => {
        notificationService.info('Uploading firmware to ' + (project.boardConfig.port || 'Auto') + '...');
        await project.startUpload();
        const status = useProjectStore.getState().buildProgress.status;
        if (status === 'success') {
          notificationService.success('Firmware flashed successfully!');
        } else if (status === 'failed') {
          notificationService.error('Firmware upload failed. Check Build Monitor for details.');
        }
      },
    },
    {
      id: 'build.clean',
      title: 'Clear Project Cache Memory',
      category: 'Build',
      action: async () => {
        panel.setActiveTab('output');
        const res = await project.cleanBuild();
        if (res.success) {
          notificationService.info(
            `Cleared project cache memory (${(res.freedBytes || 0) > 0 ? `${res.formattedSize} freed` : 'already clean'}).`
          );
        } else {
          notificationService.error(res.error || 'Open a project folder before clearing cache memory.');
        }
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
      title: 'Turbo IDE Hardware Library Manager',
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
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'claude' } }));
      },
    },
    {
      id: 'ai.copilot',
      title: 'Launch GitHub Copilot CLI in Terminal',
      category: 'AI Assistant',
      action: () => {
        panel.setActiveTab('terminal');
        app.setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'copilot' } }));
      },
    },
    {
      id: 'ai.antigravity',
      title: 'Launch Antigravity Agentic CLI in Terminal',
      category: 'AI Assistant',
      action: () => {
        panel.setActiveTab('terminal');
        app.setBottomPanelVisible(true);
        window.dispatchEvent(new CustomEvent('turbo:run-terminal-command', { detail: { command: 'antigravity' } }));
      },
    },
    {
      id: 'theme.toggle',
      title: 'Cycle Color Theme',
      category: 'Preferences',
      action: () => {
        const idx = THEME_DEFINITIONS.findIndex((t) => t.id === settings.theme);
        const next = THEME_DEFINITIONS[(idx + 1) % THEME_DEFINITIONS.length];
        settings.setTheme(next.id);
        notificationService.info(`Switched to ${next.name} theme`);
      },
    },
    {
      id: 'theme.night_light_toggle',
      title: `Night Light: ${settings.nightLightEnabled ? 'Turn Off' : 'Turn On'} (${settings.nightLightIntensity}%)`,
      category: 'Preferences',
      action: () => {
        settings.toggleNightLight();
        const next = useSettingsStore.getState();
        notificationService.info(
          next.nightLightEnabled
            ? `Night Light enabled (${next.nightLightIntensity}% intensity)`
            : 'Night Light turned off'
        );
      },
    },
    {
      id: 'editor.toggle_auto_save',
      title: `Auto Save Mode: ${settings.autoSave ? 'Deactivate (Turn Off)' : 'Activate (Turn On)'}`,
      category: 'Preferences',
      action: () => {
        const next = !useSettingsStore.getState().autoSave;
        settings.setAutoSave(next);
        notificationService.info(
          next
            ? `Auto Save Mode activated (${useSettingsStore.getState().autoSaveDelayMs} ms delay)`
            : 'Auto Save Mode deactivated'
        );
      },
    },
    ...THEME_DEFINITIONS.map((def) => ({
      id: `theme.set.${def.id}`,
      title: `Theme: ${def.name} (${def.tone})`,
      category: 'Theme',
      action: () => {
        settings.setTheme(def.id);
        notificationService.info(`Switched to ${def.name} theme`);
      },
    })),
    ...UI_FONT_DEFINITIONS.map((font) => ({
      id: `font.ui.${font.id}`,
      title: `Interface Font: ${font.name}`,
      category: 'Font',
      action: () => {
        settings.setUiFontFamily(font.id);
        notificationService.info(`Interface font set to ${font.name}`);
      },
    })),
    ...CODE_FONT_DEFINITIONS.map((font) => ({
      id: `font.code.${font.id}`,
      title: `Code Font: ${font.name}`,
      category: 'Font',
      action: () => {
        settings.setCodeFontFamily(font.id);
        notificationService.info(`Code & terminal font set to ${font.name}`);
      },
    })),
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
    // Run and Debug Commands
    {
      id: 'debug.start',
      title: 'Debug: Start Debugging / Continue',
      category: 'Debug',
      shortcut: 'F5',
      action: async () => {
        const dbg = useDebugStore.getState();
        app.setActiveView('debug');
        app.setSidebarVisible(true);
        if (dbg.status === 'paused') {
          dbg.continueExecution();
        } else {
          await dbg.startDebugging();
        }
      },
    },
    {
      id: 'debug.stop',
      title: 'Debug: Stop Debugging',
      category: 'Debug',
      shortcut: 'Shift+F5',
      action: async () => {
        await useDebugStore.getState().stopDebugging();
      },
    },
    {
      id: 'debug.step_over',
      title: 'Debug: Step Over',
      category: 'Debug',
      shortcut: 'F10',
      action: () => {
        useDebugStore.getState().stepOver();
      },
    },
    {
      id: 'debug.step_into',
      title: 'Debug: Step Into',
      category: 'Debug',
      shortcut: 'F11',
      action: () => {
        useDebugStore.getState().stepInto();
      },
    },
    {
      id: 'debug.step_out',
      title: 'Debug: Step Out',
      category: 'Debug',
      shortcut: 'Shift+F11',
      action: () => {
        useDebugStore.getState().stepOut();
      },
    },
    {
      id: 'debug.toggle_breakpoint',
      title: 'Debug: Toggle Breakpoint at Current Line',
      category: 'Debug',
      shortcut: 'F9',
      action: () => {
        const editor = useEditorStore.getState();
        if (editor.activeFilePath && editor.cursorPosition.lineNumber) {
          useDebugStore.getState().toggleBreakpoint(editor.activeFilePath, editor.cursorPosition.lineNumber);
        }
      },
    },
    {
      id: 'debug.focus_view',
      title: 'View: Open Run and Debug Sidebar',
      category: 'Debug',
      shortcut: 'Ctrl+Shift+D',
      action: () => {
        app.setActiveView('debug');
        app.setSidebarVisible(true);
      },
    },
  ];
};
