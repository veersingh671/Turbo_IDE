import React from 'react';
import { useEditorStore } from '../../stores/editorStore';
import { EditorTab } from './EditorTab';
import { MoreHorizontal, SplitSquareVertical } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';

export const EditorTabs: React.FC = () => {
  const { openFiles, activeFilePath, closeAllFiles } = useEditorStore();

  return (
    <div className="editor-tabs-bar">
      <div className="editor-tabs-scroll">
        {openFiles.map((file) => (
          <EditorTab
            key={file.path}
            file={file}
            isActive={file.path === activeFilePath}
          />
        ))}
      </div>

      <div className="editor-tabs-actions">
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
