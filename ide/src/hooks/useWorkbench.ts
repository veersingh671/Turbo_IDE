import { useEffect } from 'react';
import { useAppStore } from '../stores/appStore';
import { usePanelStore } from '../stores/panelStore';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useDebugStore } from '../stores/debugStore';
import { platformioService } from '../services/platformioService';
import { writeClipboardText } from '../utils/clipboard';

export const useWorkbench = () => {
  // Single global keyboard shortcut listener reading live store state without subscribing root App to store churn.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const ide = (window as any).ideBackend;
      const commandKey = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isPlainInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') &&
        !target.closest('.monaco-editor') &&
        !target.closest('.xterm');

      const app = useAppStore.getState();
      const editor = useEditorStore.getState();
      const settings = useSettingsStore.getState();
      const project = useProjectStore.getState();
      const panel = usePanelStore.getState();

      // Copy any selected page text (logs, panels, descriptions) using the reliable app clipboard bridge.
      if (commandKey && !e.shiftKey && !e.altKey && key === 'c') {
        const handledByControl =
          isPlainInput ||
          Boolean(target?.closest('.xterm')) ||
          Boolean(target?.closest('.monaco-editor')) ||
          Boolean(target?.isContentEditable);
        if (!handledByControl) {
          const selectedText = window.getSelection()?.toString() ?? '';
          if (selectedText) {
            e.preventDefault();
            void writeClipboardText(selectedText);
            return;
          }
        }
      }

      // Skip bare function/toggle shortcuts when user is typing in modal/panel inputs (allow Ctrl combos & Esc).
      if (isPlainInput && !commandKey) {
        return;
      }

      if (commandKey && e.shiftKey && key === 'm') {
        e.preventDefault();
        ide?.windowMaximize?.();
      } else if (commandKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        settings.setUiFontSize(settings.uiFontSize + 1);
        settings.setEditorFontSize(settings.editorFontSize + 1);
        settings.setUiZoom(settings.uiZoomLevel + 0.08);
      } else if (commandKey && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        settings.setUiFontSize(settings.uiFontSize - 1);
        settings.setEditorFontSize(settings.editorFontSize - 1);
        settings.setUiZoom(settings.uiZoomLevel - 0.08);
      } else if (commandKey && e.key === '0') {
        e.preventDefault();
        settings.resetFontSizes();
      } else if (commandKey && e.shiftKey && key === 'p') {
        e.preventDefault();
        app.setCommandPaletteOpen(!app.commandPaletteOpen);
      } else if (commandKey && !e.shiftKey && key === 'n') {
        e.preventDefault();
        void editor.createNewFileTab();
      } else if (commandKey && e.shiftKey && key === 'o') {
        e.preventDefault();
        if (ide?.openFile) {
          void ide.openFile().then((file: any) => {
            if (!file?.path) return;
            if (file.isIno) {
              editor.openFile({
                path: file.path,
                name: file.name,
                language: 'cpp',
                content: file.content,
                isDirty: false,
              });
            } else {
              void editor.openFileFromDisk(file.path);
            }
          });
        }
      } else if (commandKey && !e.shiftKey && key === 'o') {
        e.preventDefault();
        void project.openProjectFolder();
      } else if (commandKey && !e.shiftKey && e.key === ',') {
        e.preventDefault();
        app.setSettingsModalOpen(true);
      } else if (commandKey && e.shiftKey && key === 'e') {
        e.preventDefault();
        app.setActiveView('explorer');
        app.setSidebarVisible(true);
      } else if (commandKey && !e.shiftKey && !e.altKey && key === 'f') {
        if (
          !e.defaultPrevented &&
          !isPlainInput &&
          editor.activeFilePath &&
          !editor.activeFilePath.startsWith('virtual://')
        ) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('editor:action', { detail: { action: 'find' } }));
        }
      } else if (commandKey && e.shiftKey && key === 'f') {
        e.preventDefault();
        app.setActiveView('search');
        app.setSidebarVisible(true);
      } else if (commandKey && e.shiftKey && key === 'g') {
        e.preventDefault();
        app.setActiveView('git');
        app.setSidebarVisible(true);
      } else if (commandKey && e.shiftKey && key === 'x') {
        e.preventDefault();
        app.setActiveView('extensions');
        app.setSidebarVisible(true);
      } else if (commandKey && !e.shiftKey && key === 'b') {
        e.preventDefault();
        app.toggleSidebar();
      } else if (commandKey && e.key === '`') {
        e.preventDefault();
        panel.setActiveTab('terminal');
        app.toggleBottomPanel();
      } else if (commandKey && !e.shiftKey && key === 't') {
        e.preventDefault();
        if (editor.activeFilePath) {
          window.dispatchEvent(new CustomEvent('editor:action', { detail: { action: 'format' } }));
        }
      } else if (commandKey && e.altKey && !e.shiftKey && key === 's') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('turbo:export-binary'));
      } else if (commandKey && e.altKey && !e.shiftKey && key === 'k') {
        e.preventDefault();
        void platformioService.showProjectFolder();
      } else if (commandKey && !e.shiftKey && key === 's') {
        e.preventDefault();
        if (editor.activeFilePath) void editor.saveFile(editor.activeFilePath);
      } else if (commandKey && e.shiftKey && key === 's') {
        e.preventDefault();
        void editor.saveAll();
      } else if (commandKey && ((e.shiftKey && key === 'b') || (!e.shiftKey && key === 'r'))) {
        e.preventDefault();
        void project.startBuild();
      } else if (commandKey && e.shiftKey && key === 'u') {
        e.preventDefault();
        void project.startUpload({ useProgrammer: true });
      } else if (commandKey && key === 'u') {
        e.preventDefault();
        void project.startUpload();
      } else if (commandKey && e.shiftKey && key === 'd') {
        e.preventDefault();
        app.setActiveView('debug');
        app.setSidebarVisible(true);
      } else if (e.key === 'F5') {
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
      } else if (e.key === 'F6') {
        e.preventDefault();
        useDebugStore.getState().pauseExecution();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (editor.activeFilePath && editor.cursorPosition.lineNumber) {
          useDebugStore.getState().toggleBreakpoint(editor.activeFilePath, editor.cursorPosition.lineNumber);
        }
      } else if (e.key === 'F10') {
        e.preventDefault();
        useDebugStore.getState().stepOver();
      } else if (e.key === 'F11') {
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
  }, []);
};
