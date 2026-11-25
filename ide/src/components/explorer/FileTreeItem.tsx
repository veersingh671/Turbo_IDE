import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
} from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from './FileLanguageIcon';

interface FileTreeItemProps {
  item: FileTreeItemData;
  depth?: number;
}

export const FileTreeItem: React.FC<FileTreeItemProps> = ({ item, depth = 0 }) => {
  const [isOpen, setIsOpen] = useState(true);
  const { activeFilePath, openFileFromDisk } = useEditorStore();

  const isSelected = activeFilePath === item.path;

  const handleClick = () => {
    if (item.isDirectory) {
      setIsOpen(!isOpen);
    } else {
      openFileFromDisk(item.path);
    }
  };

  return (
    <div>
      <div
        onClick={handleClick}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          padding: '2px 8px',
          paddingLeft: `${depth * 14 + 8}px`,
          fontSize: '13px',
          cursor: 'pointer',
          backgroundColor: isSelected ? 'var(--bg-selected)' : 'transparent',
          color: isSelected ? '#ffffff' : 'var(--text-primary)',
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
            {isOpen ? <FolderOpen size={14} color="#CCA700" /> : <Folder size={14} color="#CCA700" />}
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
            <FileTreeItem key={child.path} item={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};
