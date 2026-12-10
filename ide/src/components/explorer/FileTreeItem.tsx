import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, ChevronDown, Loader2 } from 'lucide-react';
import { FileTreeItemData } from '../../types/editor';
import { FileLanguageIcon } from './FileLanguageIcon';
import { FolderIcon } from './FolderIcon';
import { ExplorerContextMenu } from './ExplorerContextMenu';

export type GitStatusCode = 'M' | 'U' | 'A' | 'D' | 'R' | null;

export interface InlineCreateState {
  parentPath: string;
  isDirectory: boolean;
}

interface InlineNameInputProps {
  depth: number;
  isDirectory: boolean;
  initialValue?: string;
  placeholder?: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
}

export const InlineNameInput: React.FC<InlineNameInputProps> = ({
  depth,
  isDirectory,
  initialValue = '',
  placeholder,
  onSubmit,
  onCancel,
}) => {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const dotIndex = initialValue.lastIndexOf('.');
    if (!isDirectory && dotIndex > 0) {
      input.setSelectionRange(0, dotIndex);
    } else {
      input.select();
    }
  }, [initialValue, isDirectory]);

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    const trimmed = value.trim();
    if (trimmed) onSubmit(trimmed);
    else onCancel();
  };

  return (
    <div
      className="file-tree-row is-editing"
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      onClick={(event) => event.stopPropagation()}
    >
      {Array.from({ length: depth }).map((_, idx) => (
        <span
          key={idx}
          className="explorer-indent-guide"
          style={{ left: `${idx * 12 + 14}px` }}
        />
      ))}
      <span className="file-tree-chevron-slot" />
      {isDirectory ? (
        <FolderIcon name={value || 'folder'} isOpen={false} size={16} />
      ) : (
        <FileLanguageIcon fileName={value || 'file.cpp'} size={15} />
      )}
      <input
        ref={inputRef}
        type="text"
        className="explorer-inline-input"
        value={value}
        placeholder={placeholder || (isDirectory ? 'folder-name' : 'file_name.cpp')}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            committedRef.current = true;
            onCancel();
          }
        }}
        onBlur={commit}
      />
    </div>
  );
};

interface FileTreeItemProps {
  item: FileTreeItemData;
  depth?: number;
  expandedPaths: Set<string>;
  selectedPath: string | null;
  activeFilePath: string | null;
  loadingPaths: Set<string>;
  renamingPath: string | null;
  creatingEntry: InlineCreateState | null;
  gitStatusMap: Map<string, GitStatusCode>;
  gitDirtyFolders: Set<string>;
  projectPath: string;
  onToggleFolder: (item: FileTreeItemData) => void;
  onSelectEntry: (item: FileTreeItemData) => void;
  onStartCreate: (parentPath: string, isDirectory: boolean) => void;
  onConfirmCreate: (parentPath: string, name: string, isDirectory: boolean) => void;
  onCancelCreate: () => void;
  onStartRename: (path: string) => void;
  onConfirmRename: (item: FileTreeItemData, newName: string) => void;
  onCancelRename: () => void;
  onRequestDelete: (item: FileTreeItemData) => void;
  onRefresh: () => void;
  onCopyText: (text: string, label: string) => void;
}

export const FileTreeItem: React.FC<FileTreeItemProps> = ({
  item,
  depth = 0,
  expandedPaths,
  selectedPath,
  activeFilePath,
  loadingPaths,
  renamingPath,
  creatingEntry,
  gitStatusMap,
  gitDirtyFolders,
  projectPath,
  onToggleFolder,
  onSelectEntry,
  onStartCreate,
  onConfirmCreate,
  onCancelCreate,
  onStartRename,
  onConfirmRename,
  onCancelRename,
  onRequestDelete,
  onRefresh,
  onCopyText,
}) => {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);

  const isOpen = item.isDirectory && expandedPaths.has(item.path);
  const isLoading = loadingPaths.has(item.path);
  const isFocused = selectedPath === item.path;
  const isActiveFile = !item.isDirectory && activeFilePath === item.path;
  const isRenaming = renamingPath === item.path;
  const gitStatus = !item.isDirectory ? gitStatusMap.get(item.path) || null : null;
  const hasDirtyDescendants = item.isDirectory && gitDirtyFolders.has(item.path);

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    onSelectEntry(item);
    if (item.isDirectory) {
      onToggleFolder(item);
    }
  };

  if (isRenaming) {
    return (
      <InlineNameInput
        depth={depth}
        isDirectory={item.isDirectory}
        initialValue={item.name}
        onSubmit={(nextName) => onConfirmRename(item, nextName)}
        onCancel={onCancelRename}
      />
    );
  }

  const gitClass = gitStatus ? `git-status-${gitStatus.toLowerCase()}` : hasDirtyDescendants ? 'git-folder-dirty' : '';
  const absolutePath = projectPath
    ? `${projectPath.replace(/[\\/]+$/, '')}/${item.path}`
    : item.path;

  return (
    <div className="file-tree-node">
      <div
        role="treeitem"
        aria-expanded={item.isDirectory ? isOpen : undefined}
        aria-selected={isFocused || isActiveFile}
        data-tree-path={item.path}
        className={`file-tree-row ${item.isDirectory ? 'is-folder' : 'is-file'} ${
          isActiveFile ? 'is-active-file' : ''
        } ${isFocused ? 'is-selected' : ''} ${gitClass}`}
        onClick={handleClick}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setMenu({ x: event.clientX, y: event.clientY });
        }}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        title={item.path}
      >
        {Array.from({ length: depth }).map((_, idx) => (
          <span
            key={idx}
            className="explorer-indent-guide"
            style={{ left: `${idx * 12 + 14}px` }}
          />
        ))}

        <span className="file-tree-chevron-slot">
          {item.isDirectory ? (
            isLoading ? (
              <Loader2 size={12} className="animate-spin" color="var(--text-muted)" />
            ) : isOpen ? (
              <ChevronDown size={14} color="var(--text-muted)" />
            ) : (
              <ChevronRight size={14} color="var(--text-muted)" />
            )
          ) : null}
        </span>

        {item.isDirectory ? (
          <FolderIcon name={item.name} isOpen={isOpen} size={16} />
        ) : (
          <FileLanguageIcon fileName={item.name} size={15} />
        )}

        <span className="file-tree-label">{item.name}</span>

        {gitStatus && (
          <span className={`explorer-git-badge is-${gitStatus.toLowerCase()}`}>
            {gitStatus}
          </span>
        )}
        {!gitStatus && hasDirtyDescendants && (
          <span className="explorer-git-dot" title="Contains modified or untracked files" />
        )}
      </div>

      {item.isDirectory && isOpen && (
        <div role="group" className="file-tree-children">
          {creatingEntry && creatingEntry.parentPath === item.path && (
            <InlineNameInput
              depth={depth + 1}
              isDirectory={creatingEntry.isDirectory}
              onSubmit={(name) => onConfirmCreate(item.path, name, creatingEntry.isDirectory)}
              onCancel={onCancelCreate}
            />
          )}
          {(item.children || []).map((child) => (
            <FileTreeItem
              key={child.path}
              item={child}
              depth={depth + 1}
              expandedPaths={expandedPaths}
              selectedPath={selectedPath}
              activeFilePath={activeFilePath}
              loadingPaths={loadingPaths}
              renamingPath={renamingPath}
              creatingEntry={creatingEntry}
              gitStatusMap={gitStatusMap}
              gitDirtyFolders={gitDirtyFolders}
              projectPath={projectPath}
              onToggleFolder={onToggleFolder}
              onSelectEntry={onSelectEntry}
              onStartCreate={onStartCreate}
              onConfirmCreate={onConfirmCreate}
              onCancelCreate={onCancelCreate}
              onStartRename={onStartRename}
              onConfirmRename={onConfirmRename}
              onCancelRename={onCancelRename}
              onRequestDelete={onRequestDelete}
              onRefresh={onRefresh}
              onCopyText={onCopyText}
            />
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
          onNewFile={() => onStartCreate(item.path, false)}
          onNewFolder={() => onStartCreate(item.path, true)}
          onRename={() => onStartRename(item.path)}
          onDelete={() => onRequestDelete(item)}
          onCopyPath={() => onCopyText(absolutePath, 'Copied full path')}
          onCopyRelativePath={() => onCopyText(item.path, 'Copied relative path')}
          onReveal={() => void window.ideBackend?.fs?.reveal?.(item.path)}
        />
      )}
    </div>
  );
};
