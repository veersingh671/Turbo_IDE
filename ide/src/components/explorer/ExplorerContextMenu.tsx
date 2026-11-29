import React, { useEffect } from 'react';
import { Copy, FilePlus, FolderPlus, FolderOpen, Pencil, RefreshCw, Trash2 } from 'lucide-react';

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
  onReveal: () => void;
  onRefresh: () => void;
}

export const ExplorerContextMenu: React.FC<ExplorerContextMenuProps> = ({
  x, y, isDirectory, onClose, onNewFile, onNewFolder, onRename, onDelete, onCopyPath, onReveal, onRefresh,
}) => {
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener('click', close);
    window.addEventListener('blur', close);
    return () => { window.removeEventListener('click', close); window.removeEventListener('blur', close); };
  }, [onClose]);

  const item = (label: string, icon: React.ReactNode, action: () => void, danger = false) => (
    <button className={`explorer-context-item ${danger ? 'is-danger' : ''}`} onClick={(event) => { event.stopPropagation(); action(); onClose(); }}>
      {icon}<span>{label}</span>
    </button>
  );

  return (
    <div className="explorer-context-menu" style={{ left: x, top: y }} onContextMenu={(event) => event.preventDefault()}>
      {isDirectory && item('New File', <FilePlus size={14} />, onNewFile)}
      {isDirectory && item('New Folder', <FolderPlus size={14} />, onNewFolder)}
      {isDirectory && <div className="explorer-context-separator" />}
      {item('Rename', <Pencil size={14} />, onRename)}
      {item('Copy Path', <Copy size={14} />, onCopyPath)}
      {item('Reveal in File Explorer', <FolderOpen size={14} />, onReveal)}
      {item('Refresh Explorer', <RefreshCw size={14} />, onRefresh)}
      <div className="explorer-context-separator" />
      {item('Delete', <Trash2 size={14} />, onDelete, true)}
    </div>
  );
};
