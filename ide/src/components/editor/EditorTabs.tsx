import React from 'react';
import { useEditorStore } from '../../stores/editorStore';
import { EditorTab } from './EditorTab';
import { Copy, FilePlus2, Save, X, XCircle } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { notificationService } from '../../services/notificationService';
import { writeClipboardText } from '../../utils/clipboard';

export const EditorTabs: React.FC = () => {
  const openFiles = useEditorStore((s) => s.openFiles);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const saveAll = useEditorStore((s) => s.saveAll);
  const createNewFileTab = useEditorStore((s) => s.createNewFileTab);
  const closeOtherFiles = useEditorStore((s) => s.closeOtherFiles);
  const closeAllFiles = useEditorStore((s) => s.closeAllFiles);

  const dirtyCount = openFiles.filter((f) => f.isDirty).length;

  const handleCopyPath = async () => {
    if (!activeFilePath) return;
    const ok = await writeClipboardText(activeFilePath);
    if (ok) notificationService.info(`Copied path: ${activeFilePath}`);
    else notificationService.error('Could not copy file path');
  };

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
        <button
          type="button"
          className="editor-tab-new-btn"
          title="New File (Ctrl+N)"
          onClick={() => void createNewFileTab()}
        >
          <FilePlus2 size={13.5} />
        </button>
      </div>

      {openFiles.length > 0 && (
        <div className="editor-tabs-actions">
          {dirtyCount > 0 && (
            <button
              type="button"
              className="editor-tabs-save-pill"
              title={`Save ${dirtyCount} unsaved file${dirtyCount > 1 ? 's' : ''} (Ctrl+Shift+S)`}
              onClick={async () => {
                const ok = await saveAll();
                if (ok) {
                  notificationService.success(
                    `Saved ${dirtyCount} file${dirtyCount > 1 ? 's' : ''}`
                  );
                } else {
                  notificationService.error('Could not save one or more files');
                }
              }}
            >
              <Save size={12.5} />
              <span>Save {dirtyCount > 1 ? `(${dirtyCount})` : ''}</span>
            </button>
          )}
          {activeFilePath && (
            <IconButton
              size="sm"
              title="Copy Active File Path"
              icon={<Copy size={13.5} />}
              onClick={handleCopyPath}
            />
          )}
          {openFiles.length > 1 && activeFilePath && (
            <IconButton
              size="sm"
              title="Close Other Tabs"
              icon={<XCircle size={13.5} />}
              onClick={() => closeOtherFiles(activeFilePath)}
            />
          )}
          <IconButton
            size="sm"
            title="Close All Tabs"
            icon={<X size={14} />}
            onClick={closeAllFiles}
          />
        </div>
      )}
    </div>
  );
};
