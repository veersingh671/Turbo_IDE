import React from 'react';
import { Workbench } from '../components/workbench/Workbench';
import { useWorkbench } from '../hooks/useWorkbench';
import { useTheme } from '../hooks/useTheme';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { useDeviceStore } from '../stores/deviceStore';
import { StartupScreen } from '../components/startup/StartupScreen';

export const App: React.FC = () => {
  const [isStarting, setIsStarting] = React.useState(true);
  // Mount global keyboard shortcuts and theme sync
  useWorkbench();
  useTheme();

  React.useEffect(() => {
    void useProjectStore.getState().syncWorkspaceFromBackend();
    const timer = window.setTimeout(() => setIsStarting(false), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  // Keep board discovery available across the workbench, not only after opening Serial Monitor.
  React.useEffect(() => {
    const scanPorts = useDeviceStore.getState().scanPorts;
    const syncPorts = async () => {
      const ports = await scanPorts();
      const device = useDeviceStore.getState();
      const project = useProjectStore.getState();
      const selected = device.connection.port || ports.find((port) => {
        const text = `${port.description || ''} ${port.manufacturer || ''}`.toLowerCase();
        return !text.includes('bluetooth');
      })?.port;
      if (selected && project.boardConfig.port !== selected) {
        project.setBoardConfig({ port: selected });
      }
    };

    void syncPorts();
    const interval = window.setInterval(() => { void syncPorts(); }, 2500);
    return () => window.clearInterval(interval);
  }, []);

  React.useEffect(() => {
    const unsubscribe = window.ideBackend?.onCliOpenTarget?.((target) => {
      if (target.isDirectory) {
        const name = target.path.split(/[/\\]/).pop() || 'Project';
        const project = useProjectStore.getState();
        project.setProjectPath(target.path, name);
      } else {
        const editor = useEditorStore.getState();
        editor.openFileFromDisk(target.path);
      }
    });
    return unsubscribe;
  }, []);

  return isStarting ? <StartupScreen /> : <Workbench />;
};
