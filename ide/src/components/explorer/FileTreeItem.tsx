import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  Braces,
  Boxes,
  BookOpen,
  Code2,
  Database,
  FileCode2,
  FlaskConical,
  GitBranch,
  Hammer,
  Image,
  Library,
  Package,
  Settings2,
} from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from './FileLanguageIcon';
import { ExplorerContextMenu } from './ExplorerContextMenu';
import { notificationService } from '../../services/notificationService';

interface FileTreeItemProps {
  item: FileTreeItemData;
  depth?: number;
  onRefresh?: () => void;
  collapseToken?: number;
}

export const FileTreeItem: React.FC<FileTreeItemProps> = ({ item, depth = 0, onRefresh = () => undefined, collapseToken = 0 }) => {
  const [isOpen, setIsOpen] = useState(true);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const { activeFilePath, openFileFromDisk } = useEditorStore();

  const isSelected = activeFilePath === item.path;

  useEffect(() => {
    if (collapseToken > 0) setIsOpen(false);
  }, [collapseToken]);

  const handleClick = () => {
    if (item.isDirectory) {
      setIsOpen(!isOpen);
    } else {
      openFileFromDisk(item.path);
    }
  };

  const folderName = item.name.toLowerCase();
  const folderIcon = () => {
    const props = { className: 'folder-icon', size: 16, strokeWidth: 1.8 };
    if (folderName === 'src') return <Code2 {...props} />;
    if (folderName === 'include') return <FileCode2 {...props} />;
    if (folderName === 'lib') return <Library {...props} />;
    if (folderName === 'test' || folderName === 'tests') return <FlaskConical {...props} />;
    if (folderName === 'examples') return <BookOpen {...props} />;
    if (folderName === 'data') return <Database {...props} />;
    if (folderName === 'docs' || folderName === 'documentation') return <BookOpen {...props} />;
    if (folderName === '.pio' || folderName === 'build') return <Hammer {...props} />;
    if (folderName === '.git') return <GitBranch {...props} />;
    if (folderName === 'node_modules') return <Package {...props} />;
    if (folderName === 'dist') return <Boxes {...props} />;
    if (folderName === 'assets') return <Image {...props} />;
    if (folderName === 'components') return <Braces {...props} />;
    if (folderName === 'config') return <Settings2 {...props} />;
    return isOpen ? <FolderOpen {...props} /> : <Folder {...props} />;
  };

  return (
    <div>
      <div
        className={`file-tree-row ${item.isDirectory ? 'is-folder' : 'is-file'} ${isSelected ? 'is-selected' : ''}`}
        onClick={handleClick}
        onDoubleClick={() => { if (!item.isDirectory) openFileFromDisk(item.path); }}
        onContextMenu={(event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          minHeight: 'var(--row-height-tree, 26px)',
          padding: '3px 8px',
          paddingLeft: `${depth * 16 + 8}px`,
          fontSize: 'var(--ui-font-size-base, 13.5px)',
          cursor: 'pointer',
          backgroundColor: isSelected ? 'var(--bg-selected)' : 'transparent',
          color: isSelected ? 'var(--text-selected, #ffffff)' : 'var(--text-primary)',
          userSelect: 'none',
        }}
        onMouseEnter={(e) => {
          if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        {item.isDirectory ? (
          <>
            {isOpen ? <ChevronDown size={14} color="var(--text-muted)" /> : <ChevronRight size={14} color="var(--text-muted)" />}
            {folderIcon()}
          </>
        ) : (
          <span style={{ marginLeft: '14px', display: 'flex', alignItems: 'center' }}>
            <FileLanguageIcon fileName={item.name} />
          </span>
        )}
        <span style={{ whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
          {item.name}
        </span>
      </div>

      {item.isDirectory && isOpen && item.children && (
        <div>
          {item.children.map((child) => (
            <FileTreeItem key={child.path} item={child} depth={depth + 1} onRefresh={onRefresh} collapseToken={collapseToken} />
          ))}
        </div>
      )}
      {menu && (
        <ExplorerContextMenu
          x={menu.x}
          y={menu.y}
          isDirectory={item.isDirectory}
          onClose={() => setMenu(null)}
          onRefresh={onRefresh}
          onNewFile={() => void createEntry(false)}
          onNewFolder={() => void createEntry(true)}
          onRename={() => void renameEntry()}
          onDelete={() => void deleteEntry()}
          onCopyPath={() => void navigator.clipboard?.writeText(item.path)}
          onReveal={() => void window.ideBackend?.fs?.reveal?.(item.path)}
        />
      )}
    </div>
  );

  async function createEntry(directory: boolean) {
    const name = window.prompt(directory ? 'New folder name' : 'New file name', directory ? 'new-folder' : 'new_file.cpp');
    if (!name?.trim() || !window.ideBackend?.fs) return;
    const target = `${item.isDirectory ? item.path + '/' : ''}${name.trim()}`;
    const result = directory
      ? await window.ideBackend.fs.createDirectory?.(target)
      : await window.ideBackend.fs.createFile(target, '');
    if (result?.success !== false) { notificationService.success(`Created ${name.trim()}`); onRefresh(); }
    else notificationService.error(result?.error || 'Unable to create entry');
  }

  async function renameEntry() {
    const nextName = window.prompt('Rename', item.name);
    if (!nextName?.trim() || nextName.trim() === item.name || !window.ideBackend?.fs?.rename) return;
    const parent = item.path.includes('/') ? item.path.slice(0, item.path.lastIndexOf('/')) + '/' : '';
    const result = await window.ideBackend.fs.rename(item.path, `${parent}${nextName.trim()}`);
    if (result.success) { notificationService.success(`Renamed to ${nextName.trim()}`); onRefresh(); }
    else notificationService.error(result.error || 'Unable to rename entry');
  }

  async function deleteEntry() {
    if (!window.confirm(`Delete ${item.name}${item.isDirectory ? ' and its contents' : ''}?`)) return;
    const result = await window.ideBackend?.fs?.delete?.(item.path);
    if (result?.success) { notificationService.success(`Deleted ${item.name}`); onRefresh(); }
    else notificationService.error(result?.error || 'Unable to delete entry');
  }
};
