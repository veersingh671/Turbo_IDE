import React, { useEffect } from 'react';
import { ExplorerToolbar } from './ExplorerToolbar';
import { FileTreeItem } from './FileTreeItem';
import { FileTreeItemData } from '../../types/editor';
import { useProjectStore } from '../../stores/projectStore';
import { notificationService } from '../../services/notificationService';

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
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          padding: '6px 12px',
          fontSize: '11px',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          PROJECT: <strong style={{ color: 'var(--text-primary)' }}>{projectName}</strong>
        </span>
      </div>
      <ExplorerToolbar onCollapseAll={handleCollapseAll} onRefresh={handleRefresh} />
      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }}>
        {treeData.map((item) => (
          <FileTreeItem key={item.path} item={item} />
        ))}
      </div>
    </div>
  );
};
