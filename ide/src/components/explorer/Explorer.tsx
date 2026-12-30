import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Circle,
  Code2,
  Ellipsis,
  FilePlus,
  Filter,
  FolderOpen,
  FolderPlus,
  GitCommitHorizontal,
  Hash,
  RefreshCw,
  Rocket,
  SaveAll,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  FileTreeItemData,
} from '../../types/editor';
import {
  FileTreeItem,
  GitStatusCode,
  InlineCreateState,
  InlineNameInput,
} from './FileTreeItem';
import { FileLanguageIcon } from './FileLanguageIcon';
import { SketchSection } from './SketchSection';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { useGitStore } from '../../stores/gitStore';
import { useAppStore } from '../../stores/appStore';
import { notificationService } from '../../services/notificationService';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { writeClipboardText } from '../../utils/clipboard';

interface OutlineSymbol {
  name: string;
  kind: 'function' | 'macro' | 'include' | 'class';
  line: number;
}

function filterTree(items: FileTreeItemData[], query: string): FileTreeItemData[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;

  const filtered: FileTreeItemData[] = [];
  for (const item of items) {
    if (item.isDirectory) {
      const childMatches = filterTree(item.children || [], q);
      if (item.name.toLowerCase().includes(q) || childMatches.length > 0) {
        filtered.push({
          ...item,
          children: childMatches,
        });
      }
    } else if (item.name.toLowerCase().includes(q) || item.path.toLowerCase().includes(q)) {
      filtered.push(item);
    }
  }
  return filtered;
}

function flattenVisibleNodes(
  items: FileTreeItemData[],
  expandedPaths: Set<string>,
  filterQuery: string,
  acc: FileTreeItemData[] = []
): FileTreeItemData[] {
  for (const item of items) {
    acc.push(item);
    if (item.isDirectory && (filterQuery.trim() !== '' || expandedPaths.has(item.path)) && item.children) {
      flattenVisibleNodes(item.children, expandedPaths, filterQuery, acc);
    }
  }
  return acc;
}

function parseFileOutline(content: string): OutlineSymbol[] {
  const symbols: OutlineSymbol[] = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('*')) return;

    const defineMatch = line.match(/^#define\s+([A-Za-z_]\w*)/);
    if (defineMatch) {
      symbols.push({ name: defineMatch[1], kind: 'macro', line: index + 1 });
      return;
    }

    const includeMatch = line.match(/^#include\s+([<"][^>"]+[>"])/);
    if (includeMatch) {
      symbols.push({ name: includeMatch[1], kind: 'include', line: index + 1 });
      return;
    }

    const classMatch = line.match(/^(?:export\s+)?(?:class|struct|interface|enum)\s+([A-Za-z_]\w*)/);
    if (classMatch) {
      symbols.push({ name: classMatch[1], kind: 'class', line: index + 1 });
      return;
    }

    const fnMatch = line.match(
      /^(?:export\s+)?(?:async\s+)?(?:function\s+([A-Za-z_]\w*)|(?:const|let|var)\s+([A-Za-z_]\w*)\s*=\s*(?:async\s+)?\([^)]*\)\s*=>|(?:static\s+|inline\s+|virtual\s+)?[\w:<>,*&\s]+\s+([A-Za-z_]\w*)\s*\([^;{}]*\)\s*\{)/
    );
    const fnName = fnMatch?.[1] || fnMatch?.[2] || fnMatch?.[3];
    if (fnName && !['if', 'for', 'while', 'switch', 'catch', 'return'].includes(fnName)) {
      symbols.push({ name: `${fnName}()`, kind: 'function', line: index + 1 });
    }
  });

  return symbols.slice(0, 120);
}

export const Explorer: React.FC = () => {
  const fileTree = useProjectStore((s) => s.fileTree);
  const loadFileTree = useProjectStore((s) => s.loadFileTree);
  const loadDirectoryChildren = useProjectStore((s) => s.loadDirectoryChildren);
  const openProjectFolder = useProjectStore((s) => s.openProjectFolder);
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectName = useProjectStore((s) => s.projectName);
  const setNewProjectModalOpen = useAppStore((s) => s.setNewProjectModalOpen);

  const openFiles = useEditorStore((s) => s.openFiles);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const setActiveFile = useEditorStore((s) => s.setActiveFile);
  const openFileFromDisk = useEditorStore((s) => s.openFileFromDisk);
  const closeFile = useEditorStore((s) => s.closeFile);
  const closeAllFiles = useEditorStore((s) => s.closeAllFiles);
  const saveAll = useEditorStore((s) => s.saveAll);

  const staged = useGitStore((s) => s.staged);
  const unstaged = useGitStore((s) => s.unstaged);
  const untracked = useGitStore((s) => s.untracked);
  const commits = useGitStore((s) => s.commits);

  // Section toggles (VS Code style)
  const [showOpenEditorsSection, setShowOpenEditorsSection] = useState(true);
  const [showSketchesSection, setShowSketchesSection] = useState(true);
  const [showOutlineSection, setShowOutlineSection] = useState(true);
  const [showTimelineSection, setShowTimelineSection] = useState(true);

  const [openEditorsExpanded, setOpenEditorsExpanded] = useState(true);
  const [workspaceExpanded, setWorkspaceExpanded] = useState(true);
  const [outlineExpanded, setOutlineExpanded] = useState(false);
  const [timelineExpanded, setTimelineExpanded] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreMenuPos, setMoreMenuPos] = useState<{ top: number; left: number }>({ top: 80, left: 80 });
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  // Tree navigation, expansion, filtering & inline editing
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => new Set(['src']));
  const [loadingPaths, setLoadingPaths] = useState<Set<string>>(() => new Set());
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [creatingEntry, setCreatingEntry] = useState<InlineCreateState | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<FileTreeItemData | null>(null);

  const treeContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSelectedPath(null);
    setCreatingEntry(null);
    setRenamingPath(null);
    setPendingDelete(null);
    setFilterQuery('');
    void loadFileTree();
  }, [projectPath, loadFileTree]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const close = () => setMoreMenuOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [moreMenuOpen]);

  // Build git status maps for Explorer file decorations
  const { gitStatusMap, gitDirtyFolders } = useMemo(() => {
    const map = new Map<string, GitStatusCode>();
    const dirtyFolders = new Set<string>();

    const record = (rawPath: string, code: GitStatusCode) => {
      const normalized = rawPath.replace(/\\/g, '/').replace(/^\.\//, '');
      map.set(normalized, code);
      const segments = normalized.split('/');
      for (let i = 1; i < segments.length; i += 1) {
        dirtyFolders.add(segments.slice(0, i).join('/'));
      }
    };

    const mapStatus = (status: string): GitStatusCode => {
      if (status === 'D') return 'D';
      if (status === 'R') return 'R';
      if (status === 'A') return 'A';
      if (status === 'U' || status === '?') return 'U';
      return 'M';
    };

    for (const item of untracked) record(item.path, 'U');
    for (const item of unstaged) record(item.path, mapStatus(item.status));
    for (const item of staged) record(item.path, mapStatus(item.status));

    return { gitStatusMap: map, gitDirtyFolders: dirtyFolders };
  }, [staged, unstaged, untracked]);

  const displayedTree = useMemo(
    () => filterTree(fileTree, filterQuery),
    [fileTree, filterQuery]
  );

  const effectiveExpandedPaths = useMemo(() => {
    if (!filterQuery.trim()) return expandedPaths;
    const next = new Set(expandedPaths);
    const collectDirs = (nodes: FileTreeItemData[]) => {
      for (const node of nodes) {
        if (node.isDirectory) {
          next.add(node.path);
          if (node.children) collectDirs(node.children);
        }
      }
    };
    collectDirs(displayedTree);
    return next;
  }, [displayedTree, expandedPaths, filterQuery]);

  const activeFile = useMemo(
    () => openFiles.find((file) => file.path === activeFilePath) || null,
    [openFiles, activeFilePath]
  );

  const outlineSymbols = useMemo(
    () => (outlineExpanded && activeFile ? parseFileOutline(activeFile.content) : []),
    [outlineExpanded, activeFile]
  );

  const handleRefresh = useCallback(() => {
    void loadFileTree();
    notificationService.info(`Refreshed ${projectName} workspace`);
  }, [loadFileTree, projectName]);

  const handleCollapseAll = useCallback(() => {
    setExpandedPaths(new Set());
  }, []);

  const handleToggleFolder = useCallback(
    async (item: FileTreeItemData) => {
      const isCurrentlyOpen = expandedPaths.has(item.path);
      if (isCurrentlyOpen) {
        setExpandedPaths((prev) => {
          const next = new Set(prev);
          next.delete(item.path);
          return next;
        });
        return;
      }

      setExpandedPaths((prev) => {
        const next = new Set(prev);
        next.add(item.path);
        return next;
      });

      if (item.isLazy || (item.hasChildren && (!item.children || item.children.length === 0))) {
        setLoadingPaths((prev) => {
          const next = new Set(prev);
          next.add(item.path);
          return next;
        });
        await loadDirectoryChildren(item.path);
        setLoadingPaths((prev) => {
          const next = new Set(prev);
          next.delete(item.path);
          return next;
        });
      }
    },
    [expandedPaths, loadDirectoryChildren]
  );

  const handleSelectEntry = useCallback(
    (item: FileTreeItemData) => {
      setSelectedPath(item.path);
      if (!item.isDirectory) {
        void openFileFromDisk(item.path);
      }
    },
    [openFileFromDisk]
  );

  const resolveCreateParent = useCallback(() => {
    if (!selectedPath) return '';
    // If selectedPath is a directory in the tree, create inside it; otherwise use its parent directory.
    const findNode = (nodes: FileTreeItemData[]): FileTreeItemData | null => {
      for (const node of nodes) {
        if (node.path === selectedPath) return node;
        if (node.isDirectory && node.children) {
          const hit = findNode(node.children);
          if (hit) return hit;
        }
      }
      return null;
    };
    const selectedNode = findNode(fileTree);
    if (selectedNode?.isDirectory) return selectedNode.path;
    return selectedPath.includes('/')
      ? selectedPath.slice(0, selectedPath.lastIndexOf('/'))
      : '';
  }, [fileTree, selectedPath]);

  const normalizeRelativeInput = useCallback(
    (rawValue: string) => {
      let cleaned = rawValue.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
      if (projectPath) {
        const normRoot = projectPath.trim().replace(/\\/g, '/').replace(/\/+$/, '');
        const lowerClean = cleaned.toLowerCase();
        const lowerRoot = normRoot.toLowerCase();
        if (lowerRoot && (lowerClean === lowerRoot || lowerClean.startsWith(`${lowerRoot}/`))) {
          cleaned = cleaned.slice(normRoot.length).replace(/^\/+/, '');
        }
      }
      return cleaned;
    },
    [projectPath]
  );

  const handleStartCreate = useCallback(
    (parentPath: string, isDirectory: boolean) => {
      if (!projectPath) {
        notificationService.warning('Open or create a project folder before creating files or folders.');
        return;
      }
      const cleanParent = normalizeRelativeInput(parentPath);
      setWorkspaceExpanded(true);
      if (cleanParent) {
        setExpandedPaths((prev) => new Set(prev).add(cleanParent));
      }
      setCreatingEntry({ parentPath: cleanParent, isDirectory });
    },
    [normalizeRelativeInput, projectPath]
  );

  const handleConfirmCreate = useCallback(
    async (parentPath: string, name: string, isDirectory: boolean) => {
      setCreatingEntry(null);
      if (!projectPath) {
        notificationService.warning('Open or create a project folder first.');
        return;
      }
      const cleanParent = normalizeRelativeInput(parentPath);
      const cleanName = normalizeRelativeInput(name);
      if (!cleanName || /^[a-zA-Z]:/.test(cleanName)) {
        notificationService.error('Enter a valid relative file or folder name inside the workspace.');
        return;
      }
      const targetPath =
        cleanParent && !cleanName.toLowerCase().startsWith(`${cleanParent.toLowerCase()}/`)
          ? `${cleanParent}/${cleanName}`
          : cleanName;
      const fsApi = window.ideBackend?.fs;
      if (!fsApi) {
        notificationService.error('Filesystem backend is unavailable');
        return;
      }

      const result = isDirectory
        ? await fsApi.createDirectory?.(targetPath)
        : await fsApi.createFile(targetPath, '');

      if (result?.success !== false) {
        const finalPath = result?.path || targetPath;
        await loadFileTree();
        if (cleanParent) {
          await loadDirectoryChildren(cleanParent);
        }
        setSelectedPath(finalPath);
        if (!isDirectory) {
          await openFileFromDisk(finalPath);
        }
        notificationService.success(`Created ${cleanName}`);
      } else {
        notificationService.error(result?.error || `Could not create ${name}`);
      }
    },
    [loadDirectoryChildren, loadFileTree, normalizeRelativeInput, openFileFromDisk, projectPath]
  );

  const handleConfirmRename = useCallback(
    async (item: FileTreeItemData, newName: string) => {
      setRenamingPath(null);
      const cleanName = normalizeRelativeInput(newName);
      if (!cleanName || cleanName === item.name) return;
      const fsApi = window.ideBackend?.fs;
      if (!fsApi?.rename) return;
      const parent = item.path.includes('/')
        ? `${item.path.slice(0, item.path.lastIndexOf('/'))}/`
        : '';
      const nextPath = `${parent}${cleanName}`;
      const result = await fsApi.rename(item.path, nextPath);
      if (result.success) {
        await loadFileTree();
        setSelectedPath(nextPath);
        notificationService.success(`Renamed to ${cleanName}`);
      } else {
        notificationService.error(result.error || 'Unable to rename entry');
      }
    },
    [loadFileTree, normalizeRelativeInput]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    const item = pendingDelete;
    setPendingDelete(null);
    const result = await window.ideBackend?.fs?.delete?.(item.path);
    if (result?.success) {
      if (!item.isDirectory) {
        closeFile(item.path);
      }
      await loadFileTree();
      notificationService.success(`Deleted ${item.name}`);
    } else {
      notificationService.error(result?.error || 'Unable to delete entry');
    }
  }, [closeFile, loadFileTree, pendingDelete]);

  const handleCopyText = useCallback(async (text: string, label: string) => {
    if (await writeClipboardText(text)) notificationService.info(label);
    else notificationService.error('Could not copy to clipboard');
  }, []);

  const handleTreeKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (creatingEntry || renamingPath) return;
      const visible = flattenVisibleNodes(displayedTree, effectiveExpandedPaths, filterQuery);
      if (visible.length === 0) return;

      const currentIndex = visible.findIndex((node) => node.path === (selectedPath || activeFilePath));
      const currentNode = currentIndex >= 0 ? visible[currentIndex] : visible[0];

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const next = visible[Math.min(visible.length - 1, currentIndex + 1)];
        if (next) setSelectedPath(next.path);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prev = visible[Math.max(0, currentIndex <= 0 ? 0 : currentIndex - 1)];
        if (prev) setSelectedPath(prev.path);
      } else if (event.key === 'ArrowRight' && currentNode.isDirectory) {
        event.preventDefault();
        if (!effectiveExpandedPaths.has(currentNode.path)) {
          void handleToggleFolder(currentNode);
        } else if (currentNode.children && currentNode.children.length > 0) {
          setSelectedPath(currentNode.children[0].path);
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (currentNode.isDirectory && effectiveExpandedPaths.has(currentNode.path)) {
          void handleToggleFolder(currentNode);
        } else if (currentNode.path.includes('/')) {
          setSelectedPath(currentNode.path.slice(0, currentNode.path.lastIndexOf('/')));
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (currentNode.isDirectory) void handleToggleFolder(currentNode);
        else void openFileFromDisk(currentNode.path);
      } else if (event.key === 'F2' && currentNode) {
        event.preventDefault();
        setRenamingPath(currentNode.path);
      } else if (event.key === 'Delete' && currentNode) {
        event.preventDefault();
        setPendingDelete(currentNode);
      }
    },
    [
      activeFilePath,
      creatingEntry,
      displayedTree,
      effectiveExpandedPaths,
      filterQuery,
      handleToggleFolder,
      openFileFromDisk,
      renamingPath,
      selectedPath,
    ]
  );

  const jumpToLine = (line: number) => {
    window.dispatchEvent(new CustomEvent('editor:reveal-line', { detail: { line } }));
  };

  return (
    <div className="explorer-view">
      {/* Top VS Code Explorer View Header */}
      <SidebarViewHeader
        title="EXPLORER"
        actions={
          <div style={{ position: 'relative' }}>
            <button
              ref={moreBtnRef}
              type="button"
              className="sidebar-icon-action"
              title="Views and More Actions..."
              onClick={(event) => {
                event.stopPropagation();
                if (!moreMenuOpen && moreBtnRef.current) {
                  const rect = moreBtnRef.current.getBoundingClientRect();
                  setMoreMenuPos({
                    top: Math.min(rect.bottom + 4, window.innerHeight - 220),
                    left: Math.max(8, Math.min(rect.right - 216, window.innerWidth - 224)),
                  });
                }
                setMoreMenuOpen((open) => !open);
              }}
            >
              <Ellipsis size={15} />
            </button>
            {moreMenuOpen && (
              <div
                className="explorer-context-menu"
                style={{ position: 'fixed', top: moreMenuPos.top, left: moreMenuPos.left }}
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    setShowOpenEditorsSection((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>{showOpenEditorsSection ? '✓ ' : '   '}Open Editors</span>
                </button>
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    setShowSketchesSection((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>{showSketchesSection ? '✓ ' : '   '}Arduino Sketches</span>
                </button>
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    setShowOutlineSection((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>{showOutlineSection ? '✓ ' : '   '}Outline</span>
                </button>
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    setShowTimelineSection((v) => !v);
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>{showTimelineSection ? '✓ ' : '   '}Timeline</span>
                </button>
                <div className="explorer-context-separator" />
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    handleRefresh();
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>Refresh Explorer</span>
                </button>
                <button
                  type="button"
                  className="explorer-context-item"
                  onClick={() => {
                    handleCollapseAll();
                    setMoreMenuOpen(false);
                  }}
                >
                  <span>Collapse Folders in Explorer</span>
                </button>
              </div>
            )}
          </div>
        }
      />

      {/* Section 1: OPEN EDITORS */}
      {showOpenEditorsSection && openFiles.length > 0 && (
        <div className="explorer-section open-editors-section">
          <div
            className="explorer-accordion-header"
            onClick={() => setOpenEditorsExpanded((v) => !v)}
            role="button"
            tabIndex={0}
            aria-expanded={openEditorsExpanded}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setOpenEditorsExpanded((v) => !v);
            }}
          >
            {openEditorsExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            <span className="explorer-accordion-title">OPEN EDITORS</span>
            <span className="explorer-section-badge">{openFiles.length}</span>
            <div className="explorer-section-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="sidebar-icon-action"
                title="Save All"
                onClick={() => void saveAll()}
              >
                <SaveAll size={13} />
              </button>
              <button
                type="button"
                className="sidebar-icon-action"
                title="Close All Editors"
                onClick={() => closeAllFiles()}
              >
                <XCircle size={13} />
              </button>
            </div>
          </div>

          {openEditorsExpanded && (
            <div className="explorer-accordion-body">
              {openFiles.map((file) => {
                const parentDir = file.path.includes('/')
                  ? file.path.slice(0, file.path.lastIndexOf('/'))
                  : '';
                const isActive = file.path === activeFilePath;
                return (
                  <div
                    key={file.path}
                    className={`open-editor-item ${isActive ? 'is-active' : ''}`}
                    onClick={() => setActiveFile(file.path)}
                    title={file.path}
                  >
                    <button
                      type="button"
                      className="open-editor-close"
                      title={`Close ${file.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        closeFile(file.path);
                      }}
                    >
                      {file.isDirty ? (
                        <Circle size={8} fill="currentColor" className="open-editor-dirty-dot" />
                      ) : (
                        <X size={13} />
                      )}
                    </button>
                    <FileLanguageIcon fileName={file.name} size={15} />
                    <span className="explorer-row-label">{file.name}</span>
                    {parentDir && <span className="explorer-row-hint">{parentDir}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Section 2: WORKSPACE FOLDER TREE */}
      <div className={`explorer-section workspace-section ${workspaceExpanded ? 'is-expanded' : ''}`}>
        <div
          className="explorer-accordion-header"
          onClick={() => setWorkspaceExpanded((v) => !v)}
          role="button"
          tabIndex={0}
          aria-expanded={workspaceExpanded}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setWorkspaceExpanded((v) => !v);
          }}
        >
          {workspaceExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span className="explorer-accordion-title" title={projectPath || projectName}>
            {projectName.toUpperCase()}
          </span>
          <div className="explorer-section-actions is-persistent" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="sidebar-icon-action"
              title="New File..."
              onClick={() => handleStartCreate(resolveCreateParent(), false)}
            >
              <FilePlus size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              title="New Folder..."
              onClick={() => handleStartCreate(resolveCreateParent(), true)}
            >
              <FolderPlus size={13} />
            </button>
            <button
              type="button"
              className={`sidebar-icon-action ${filterOpen ? 'is-toggled' : ''}`}
              title="Filter Workspace Files"
              onClick={() => {
                setFilterOpen((open) => {
                  if (open) setFilterQuery('');
                  return !open;
                });
              }}
            >
              <Filter size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              title="Refresh Explorer"
              onClick={handleRefresh}
            >
              <RefreshCw size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              title="Collapse Folders in Explorer"
              onClick={handleCollapseAll}
            >
              <ChevronsDownUp size={13} />
            </button>
          </div>
        </div>

        {workspaceExpanded && filterOpen && (
          <div className="explorer-filter-bar">
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter files & folders..."
              aria-label="Filter workspace files"
              autoFocus
            />
            {filterQuery && (
              <button
                type="button"
                className="sidebar-icon-action"
                title="Clear filter"
                onClick={() => setFilterQuery('')}
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        {workspaceExpanded && (
          <div
            ref={treeContainerRef}
            role="tree"
            aria-label={`${projectName} files`}
            tabIndex={0}
            className="explorer-tree"
            onKeyDown={handleTreeKeyDown}
            onClick={() => setSelectedPath(null)}
          >
            {creatingEntry && creatingEntry.parentPath === '' && (
              <InlineNameInput
                depth={0}
                isDirectory={creatingEntry.isDirectory}
                onSubmit={(name) => handleConfirmCreate('', name, creatingEntry.isDirectory)}
                onCancel={() => setCreatingEntry(null)}
              />
            )}

            {displayedTree.length > 0 ? (
              displayedTree.map((item) => (
                <FileTreeItem
                  key={item.path}
                  item={item}
                  expandedPaths={effectiveExpandedPaths}
                  selectedPath={selectedPath}
                  activeFilePath={activeFilePath}
                  loadingPaths={loadingPaths}
                  renamingPath={renamingPath}
                  creatingEntry={creatingEntry}
                  gitStatusMap={gitStatusMap}
                  gitDirtyFolders={gitDirtyFolders}
                  projectPath={projectPath}
                  onToggleFolder={(entry) => void handleToggleFolder(entry)}
                  onSelectEntry={handleSelectEntry}
                  onStartCreate={handleStartCreate}
                  onConfirmCreate={(parent, name, isDir) =>
                    void handleConfirmCreate(parent, name, isDir)
                  }
                  onCancelCreate={() => setCreatingEntry(null)}
                  onStartRename={(path) => setRenamingPath(path)}
                  onConfirmRename={(entry, nextName) => void handleConfirmRename(entry, nextName)}
                  onCancelRename={() => setRenamingPath(null)}
                  onRequestDelete={(entry) => setPendingDelete(entry)}
                  onRefresh={handleRefresh}
                  onCopyText={(text, label) => void handleCopyText(text, label)}
                />
              ))
            ) : (
              <div className="explorer-empty-state">
                <p>
                  {filterQuery
                    ? `No files matching "${filterQuery}".`
                    : 'No folder loaded in workspace.'}
                </p>
                {!filterQuery && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%' }}>
                    <button
                      type="button"
                      className="explorer-empty-btn"
                      onClick={() => setNewProjectModalOpen(true)}
                    >
                      <Rocket size={14} />
                      <span>New Project</span>
                    </button>
                    <button
                      type="button"
                      className="explorer-empty-btn"
                      onClick={() => void openProjectFolder()}
                    >
                      <FolderOpen size={14} />
                      <span>Open Folder</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Section 3: ARDUINO SKETCHES */}
      {showSketchesSection && <SketchSection fileTree={fileTree} />}

      {/* Bottom VS Code Sections: OUTLINE & TIMELINE */}
      <div className="explorer-collapsed-sections">
        {showOutlineSection && (
          <div className="explorer-section">
            <button
              type="button"
              className="explorer-accordion-header"
              onClick={() => setOutlineExpanded((v) => !v)}
              aria-expanded={outlineExpanded}
            >
              {outlineExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span className="explorer-accordion-title">OUTLINE</span>
              {outlineSymbols.length > 0 && (
                <span className="explorer-section-badge">{outlineSymbols.length}</span>
              )}
            </button>
            {outlineExpanded && (
              <div className="explorer-subpanel-scroll">
                {outlineSymbols.length > 0 ? (
                  outlineSymbols.map((sym, idx) => (
                    <button
                      key={`${sym.line}-${sym.name}-${idx}`}
                      type="button"
                      className="explorer-flat-row"
                      style={{ paddingLeft: '22px' }}
                      onClick={() => jumpToLine(sym.line)}
                      title={`Jump to line ${sym.line}`}
                    >
                      {sym.kind === 'macro' || sym.kind === 'include' ? (
                        <Hash size={13} color="var(--syntax-keyword)" />
                      ) : (
                        <Code2 size={13} color="var(--syntax-type)" />
                      )}
                      <span className="explorer-row-label">{sym.name}</span>
                      <span className="explorer-row-hint">:{sym.line}</span>
                    </button>
                  ))
                ) : (
                  <div className="explorer-subpanel-empty">
                    No symbols found in {activeFile?.name || 'active editor'}.
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {showTimelineSection && (
          <div className="explorer-section">
            <button
              type="button"
              className="explorer-accordion-header"
              onClick={() => setTimelineExpanded((v) => !v)}
              aria-expanded={timelineExpanded}
            >
              {timelineExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <span className="explorer-accordion-title">TIMELINE</span>
              {commits.length > 0 && (
                <span className="explorer-section-badge">{commits.length}</span>
              )}
            </button>
            {timelineExpanded && (
              <div className="explorer-subpanel-scroll">
                {commits.length > 0 ? (
                  commits.slice(0, 8).map((commitItem) => (
                    <div
                      key={commitItem.hash}
                      className="explorer-flat-row"
                      style={{ paddingLeft: '22px', cursor: 'default' }}
                      title={`${commitItem.message} (${commitItem.author})`}
                    >
                      <GitCommitHorizontal size={13} color="var(--accent-primary)" />
                      <span className="explorer-row-label">{commitItem.message}</span>
                      <span className="explorer-row-hint">{commitItem.date}</span>
                    </div>
                  ))
                ) : (
                  <div className="explorer-subpanel-empty">
                    {activeFile
                      ? `${activeFile.name} · ${activeFile.isDirty ? 'Unsaved edits' : 'Saved on disk'}`
                      : 'No timeline entries available.'}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Inline Delete Confirmation Dialog (replaces window.confirm for Electron compatibility) */}
      {pendingDelete && (
        <div className="explorer-confirm-backdrop" onClick={() => setPendingDelete(null)}>
          <div className="explorer-confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="explorer-confirm-header">
              <Trash2 size={16} color="var(--error)" />
              <span>Delete {pendingDelete.isDirectory ? 'Folder' : 'File'}</span>
            </div>
            <p className="explorer-confirm-copy">
              Are you sure you want to delete <strong>{pendingDelete.name}</strong>
              {pendingDelete.isDirectory ? ' and all of its contents' : ''}?
            </p>
            <div className="explorer-confirm-actions">
              <button
                type="button"
                className="explorer-confirm-cancel"
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="explorer-confirm-danger"
                onClick={() => void handleConfirmDelete()}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
