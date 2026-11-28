import React, { useEffect } from 'react';
import { ChevronDown, Ellipsis, FolderPlus, RefreshCw, ChevronsDownUp } from 'lucide-react';
import { ExplorerToolbar } from './ExplorerToolbar';
import { FileTreeItem } from './FileTreeItem';
import { FileTreeItemData } from '../../types/editor';
import { useProjectStore } from '../../stores/projectStore';
import { notificationService } from '../../services/notificationService';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from './FileLanguageIcon';

const FALLBACK_FILE_TREE: FileTreeItemData[] = [
  {
    name: 'include',
    path: 'include',
    isDirectory: true,
    children: [
      { name: 'app_config.h', path: 'include/app_config.h', isDirectory: false },
      { name: 'pinout_esp32.h', path: 'include/pinout_esp32.h', isDirectory: false },
    ],
  },
  {
    name: 'lib',
    path: 'lib',
    isDirectory: true,
    children: [
      {
        name: 'Sensors',
        path: 'lib/Sensors',
        isDirectory: true,
        children: [
          { name: 'SensorManager.cpp', path: 'lib/Sensors/SensorManager.cpp', isDirectory: false },
          { name: 'SensorManager.h', path: 'lib/Sensors/SensorManager.h', isDirectory: false },
        ],
      },
    ],
  },
  {
    name: 'src',
    path: 'src',
    isDirectory: true,
    children: [
      { name: 'app_main.cpp', path: 'src/app_main.cpp', isDirectory: false },
      { name: 'app_main.h', path: 'src/app_main.h', isDirectory: false },
      { name: 'main.cpp', path: 'src/main.cpp', isDirectory: false },
    ],
  },
  {
    name: 'tools',
    path: 'tools',
    isDirectory: true,
    children: [
      { name: 'frontend.md', path: 'tools/frontend.md', isDirectory: false },
      { name: 'micro_ide.py', path: 'tools/micro_ide.py', isDirectory: false },
    ],
  },
  { name: 'platformio.ini', path: 'platformio.ini', isDirectory: false },
  { name: 'IOT_BOX_FIRMWARE.ino', path: 'IOT_BOX_FIRMWARE.ino', isDirectory: false },
  { name: 'README.md', path: 'README.md', isDirectory: false },
  { name: '.gitignore', path: '.gitignore', isDirectory: false },
];

export const Explorer: React.FC = () => {
  const { fileTree, loadFileTree, projectPath, projectName } = useProjectStore();
  const { openFiles } = useEditorStore();

  useEffect(() => {
    loadFileTree();
  }, [projectPath]);

  const treeData = fileTree.length > 0 ? fileTree : FALLBACK_FILE_TREE;

  const handleRefresh = () => {
    loadFileTree();
    notificationService.info(`Refreshed ${projectName} workspace`);
  };

  const handleCollapseAll = () => {
    notificationService.info('Folders collapsed');
  };

  return (
    <div className="explorer-view" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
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
        <div style={{ borderTop: '1px solid var(--border-secondary)' }}>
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
      <div style={{ borderTop: '1px solid var(--border-secondary)' }}>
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
            {projectName.toUpperCase()}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1px' }}>
            <RefreshCw size={12} onClick={handleRefresh} style={{ cursor: 'pointer' }} />
            <FolderPlus size={12} style={{ cursor: 'pointer' }} />
            <ChevronsDownUp size={12} onClick={handleCollapseAll} style={{ cursor: 'pointer' }} />
          </div>
        </div>
        <div style={{ overflowY: 'auto', flex: 1, padding: '2px 0' }}>
          {treeData.map((item) => (
            <FileTreeItem key={item.path} item={item} />
          ))}
        </div>
      </div>
      <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-secondary)' }}>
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
