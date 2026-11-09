import React from 'react';
import { useEditorStore } from '../../stores/editorStore';
import { EditorTab } from './EditorTab';
import { MoreHorizontal, SplitSquareVertical } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';

export const EditorTabs: React.FC = () => {
  const { openFiles, activeFilePath, closeAllFiles } = useEditorStore();

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 'var(--editor-tabs-height)',
        backgroundColor: 'var(--bg-editor-tab)',
        borderBottom: '1px solid var(--border-secondary)',
        overflow: 'hidden',
      }}
    >
      {/* Scrollable list of open file tabs */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          overflowX: 'auto',
          height: '100%',
          flex: 1,
        }}
      >
        {openFiles.map((file) => (
          <EditorTab
            key={file.path}
            file={file}
            isActive={file.path === activeFilePath}
          />
        ))}
      </div>

      {/* Tab controls */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '0 6px', gap: '2px' }}>
        <IconButton
          size="sm"
          title="Split Editor Right"
          icon={<SplitSquareVertical size={14} />}
          onClick={() => notificationService.info('Editor split')}
        />
        <IconButton
          size="sm"
          title="Close All Tabs"
          icon={<MoreHorizontal size={14} />}
          onClick={closeAllFiles}
        />
      </div>
    </div>
  );
};
