import React from 'react';
import { Workbench } from '../components/workbench/Workbench';
import { useWorkbench } from '../hooks/useWorkbench';
import { useTheme } from '../hooks/useTheme';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';

export const App: React.FC = () => {
  // Mount global keyboard shortcuts and theme sync
  useWorkbench();
  useTheme();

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

  return <Workbench />;
};
