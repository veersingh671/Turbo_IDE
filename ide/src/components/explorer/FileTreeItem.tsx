import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  FileJson,
  FileSpreadsheet,
  Settings,
  File,
} from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';

interface FileTreeItemProps {
  item: FileTreeItemData;
  depth?: number;
}

export const FileTreeItem: React.FC<FileTreeItemProps> = ({ item, depth = 0 }) => {
  const [isOpen, setIsOpen] = useState(true);
  const { activeFilePath, openFile } = useEditorStore();

  const isSelected = activeFilePath === item.path;

  const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'cpp':
      case 'c':
        return <FileCode size={14} color="#569CD6" />;
      case 'h':
      case 'hpp':
        return <FileCode size={14} color="#DCDCAA" />;
      case 'ino':
        return <FileCode size={14} color="#00979D" />;
      case 'json':
        return <FileJson size={14} color="#CE9178" />;
      case 'ini':
        return <Settings size={14} color="#CCA700" />;
      case 'md':
      case 'txt':
        return <FileText size={14} color="#9D9D9D" />;
      case 'csv':
        return <FileSpreadsheet size={14} color="#4CAF50" />;
      default:
        return <File size={14} color="var(--text-secondary)" />;
    }
  };

  const handleClick = () => {
    if (item.isDirectory) {
      setIsOpen(!isOpen);
    } else {
      openFile({
        path: item.path,
        name: item.name,
        language: item.name.endsWith('.ini') ? 'ini' : item.name.endsWith('.json') ? 'json' : 'cpp',
        content: `// Source file: ${item.path}\n`,
      });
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
          padding: '3px 8px',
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
            {getFileIcon(item.name)}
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
