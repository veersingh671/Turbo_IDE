import React, { useEffect } from 'react';
import { ChevronDown, Ellipsis, FolderOpen, FolderPlus, RefreshCw, ChevronsDownUp } from 'lucide-react';
import { ExplorerToolbar } from './ExplorerToolbar';
import { FileTreeItem } from './FileTreeItem';
import { useProjectStore } from '../../stores/projectStore';
import { notificationService } from '../../services/notificationService';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from './FileLanguageIcon';
import { SketchSection } from './SketchSection';

export const Explorer: React.FC = () => {
  const { fileTree, loadFileTree, projectPath, projectName } = useProjectStore();
  const { openFiles, activeFilePath, setActiveFile } = useEditorStore();
  const [collapseToken, setCollapseToken] = React.useState(0);

  useEffect(() => {
    loadFileTree();
  }, [projectPath]);

  const handleRefresh = () => {
    loadFileTree();
    notificationService.info(`Refreshed ${projectName} workspace`);
  };

  const handleCollapseAll = () => {
    setCollapseToken((token) => token + 1);
    notificationService.info('Folders collapsed');
  };

  return (
    <div className="explorer-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        className="explorer-header"
        style={{
          height: '35px',
          padding: '0 10px',
          fontSize: '11px',
          color: 'var(--text-primary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 600, letterSpacing: '0.3px' }}>EXPLORER</span>
        <Ellipsis size={15} color="var(--text-muted)" />
      </div>
      {openFiles.length > 0 && (
        <div className="explorer-section open-editors-section" style={{ borderTop: '1px solid var(--border-secondary)' }}>
          <div
            style={{
              height: '22px',
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              padding: '0 6px',
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            <ChevronDown size={13} />
            <span>OPEN EDITORS</span>
          </div>
          {openFiles.map((file) => (
            <div
              key={file.path}
              className={`open-editor-item ${file.path === activeFilePath ? 'is-active' : ''}`}
              onClick={() => setActiveFile(file.path)}
              style={{
                height: '22px',
                display: 'flex',
                alignItems: 'center',
                padding: '0 20px',
                fontSize: '13px',
                color: 'var(--text-primary)',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
              }}
            >
              <FileLanguageIcon fileName={file.name} />
              <span style={{ marginLeft: '6px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{file.name}</span>
            </div>
          ))}
        </div>
      )}
      <SketchSection fileTree={fileTree} />
      <div className="explorer-section workspace-section" style={{ borderTop: '1px solid var(--border-secondary)' }}>
        <div
          style={{
            height: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 6px',
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-primary)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
            <ChevronDown size={13} />
            <FolderOpen className="workspace-folder-icon" size={14} />
            {projectName.toUpperCase()}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1px' }}>
            <RefreshCw size={12} onClick={handleRefresh} style={{ cursor: 'pointer' }} />
            <FolderPlus size={12} style={{ cursor: 'pointer' }} />
            <ChevronsDownUp size={12} onClick={handleCollapseAll} style={{ cursor: 'pointer' }} />
          </div>
        </div>
        <div className="explorer-tree" style={{ overflowY: 'auto', flex: 1, padding: '2px 0' }}>
          {fileTree.length > 0 ? fileTree.map((item) => (
            <FileTreeItem key={item.path} item={item} onRefresh={handleRefresh} collapseToken={collapseToken} />
          )) : (
            <div style={{ padding: '10px 16px', color: 'var(--text-muted)', fontSize: '12px' }}>
              No files in this workspace.
            </div>
          )}
        </div>
      </div>
      <div className="explorer-collapsed-sections" style={{ marginTop: 'auto', borderTop: '1px solid var(--border-secondary)' }}>
        {['OUTLINE', 'TIMELINE'].map((section) => (
          <div
            key={section}
            style={{
              height: '22px',
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              padding: '0 6px',
              borderBottom: '1px solid var(--border-secondary)',
              fontSize: '11px',
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            <ChevronDown size={13} />
            {section}
          </div>
        ))}
      </div>
    </div>
  );
};
