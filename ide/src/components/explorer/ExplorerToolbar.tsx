import React from 'react';
import { FilePlus, FolderPlus, RefreshCw, ChevronsDownUp, Github } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';
import { useAppStore } from '../../stores/appStore';

interface ExplorerToolbarProps {
  onCollapseAll: () => void;
  onRefresh: () => void;
}

export const ExplorerToolbar: React.FC<ExplorerToolbarProps> = ({ onCollapseAll, onRefresh }) => {
  const { setGitModalOpen } = useAppStore();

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
      <span className="text-sidebar-heading">EXPLORER: IOT_BOX</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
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
          onClick={() => notificationService.info('New file created in workspace')}
        />
        <IconButton
          size="sm"
          title="New Folder"
          icon={<FolderPlus size={14} />}
          onClick={() => notificationService.info('New folder created')}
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
