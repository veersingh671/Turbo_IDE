import React, { useEffect } from 'react';
import {
  Copy,
  FilePlus,
  FolderPlus,
  FolderOpen,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';

export interface ExplorerContextMenuProps {
  x: number;
  y: number;
  isDirectory: boolean;
  onClose: () => void;
  onNewFile: () => void;
  onNewFolder: () => void;
  onRename: () => void;
  onDelete: () => void;
  onCopyPath: () => void;
  onCopyRelativePath: () => void;
  onReveal: () => void;
  onRefresh: () => void;
}

export const ExplorerContextMenu: React.FC<ExplorerContextMenuProps> = ({
  x,
  y,
  isDirectory,
  onClose,
  onNewFile,
  onNewFolder,
  onRename,
  onDelete,
  onCopyPath,
  onCopyRelativePath,
  onReveal,
  onRefresh,
}) => {
  useEffect(() => {
    const close = () => onClose();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('click', close);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  // Keep menu inside viewport bounds
  const clampedLeft = Math.min(x, Math.max(8, window.innerWidth - 224));
  const clampedTop = Math.min(y, Math.max(8, window.innerHeight - 280));

  const item = (
    label: string,
    icon: React.ReactNode,
    action: () => void,
    shortcut?: string,
    danger = false
  ) => (
    <button
      type="button"
      className={`explorer-context-item ${danger ? 'is-danger' : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        action();
        onClose();
      }}
    >
      <span className="explorer-context-item-left">
        {icon}
        <span>{label}</span>
      </span>
      {shortcut && <span className="explorer-context-shortcut">{shortcut}</span>}
    </button>
  );

  return (
    <div
      className="explorer-context-menu"
      style={{ left: clampedLeft, top: clampedTop }}
      onContextMenu={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
    >
      {isDirectory && item('New File...', <FilePlus size={14} />, onNewFile)}
      {isDirectory && item('New Folder...', <FolderPlus size={14} />, onNewFolder)}
      {isDirectory && <div className="explorer-context-separator" />}
      {item('Reveal in File Explorer', <FolderOpen size={14} />, onReveal)}
      {item('Copy Path', <Copy size={14} />, onCopyPath)}
      {item('Copy Relative Path', <Copy size={14} />, onCopyRelativePath)}
      <div className="explorer-context-separator" />
      {item('Rename...', <Pencil size={14} />, onRename, 'F2')}
      {item('Refresh Explorer', <RefreshCw size={14} />, onRefresh)}
      <div className="explorer-context-separator" />
      {item('Delete', <Trash2 size={14} />, onDelete, 'Del', true)}
    </div>
  );
};
