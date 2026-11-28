import React from 'react';
import { FilePlus, RefreshCw, ChevronsDownUp, Github, Cpu } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';

interface ExplorerToolbarProps {
  onCollapseAll: () => void;
  onRefresh: () => void;
}

export const ExplorerToolbar: React.FC<ExplorerToolbarProps> = ({ onCollapseAll, onRefresh }) => {
  const { setGitModalOpen, setInoConverterModalOpen } = useAppStore();
  const { projectName } = useProjectStore();
  const { createNewFileTab } = useEditorStore();

  const handleNewFile = async () => {
    const filename = window.prompt('Enter new file name (e.g. config.h, my_sensor.cpp):', 'new_file.cpp');
    if (filename && filename.trim()) {
      await createNewFileTab(filename.trim());
      notificationService.success(`Created file ${filename.trim()}`);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 12px',
        borderBottom: '1px solid var(--border-secondary)',
      }}
    >
      <span className="text-sidebar-heading">FILES: {projectName}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
        <IconButton
          size="sm"
          title="Import & Convert Arduino .ino Sketch..."
          icon={<Cpu size={14} color="#00bfa5" />}
          onClick={() => setInoConverterModalOpen(true)}
        />
        <IconButton
          size="sm"
          title="Connect or Clone GitHub Repository"
          icon={<Github size={13} />}
          onClick={() => setGitModalOpen(true, 'clone')}
        />
        <IconButton
          size="sm"
          title="New File"
          icon={<FilePlus size={14} />}
          onClick={handleNewFile}
        />
        <IconButton
          size="sm"
          title="Refresh Explorer"
          icon={<RefreshCw size={14} />}
          onClick={onRefresh}
        />
        <IconButton
          size="sm"
          title="Collapse Folders"
          icon={<ChevronsDownUp size={14} />}
          onClick={onCollapseAll}
        />
      </div>
    </div>
  );
};
