import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  ExternalLink,
  FileArchive,
  FileCode,
  FolderOpen,
  Github,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { LibraryItem } from '../../types/project';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { resolveLibraryHeader } from '../../constants/esp32Tools';
import { writeClipboardText } from '../../utils/clipboard';

interface LibraryExample {
  name: string;
  path: string;
}

type SourceFilter = 'all' | 'installed' | 'online' | 'zip' | 'builtin';
type RegistryProviderFilter = 'all' | 'arduino_registry' | 'platformio_registry';
type TopicFilter = 'all' | 'connectivity' | 'sensors' | 'display' | 'core';
type SortMode = 'installed' | 'az';

function getTopic(lib: LibraryItem): Exclude<TopicFilter, 'all'> {
  const hay = `${lib.id} ${lib.name} ${lib.description}`.toLowerCase();
  if (/(wifi|mqtt|pubsub|webserver|asynctcp|ble|bluetooth|http|socket|ethernet|hosted)/.test(hay)) {
    return 'connectivity';
  }
  if (/(oled|lcd|tft|display|gfx|ssd1306|neopixel|fastled|led|lvgl|mipi|dsi|touch|gt911|captouch)/.test(hay)) {
    return 'display';
  }
  if (/(sensor|dht|mpu|i2c|wire|bounce|button|expander|xpowers|video|camera|i2s|audio)/.test(hay)) {
    return 'sensors';
  }
  return 'core';
}

function hasLibraryFiles(lib: LibraryItem): boolean {
  return lib.hasInstalledFiles !== false;
}

function isLibraryInstalled(lib: LibraryItem): boolean {
  return Boolean(lib.isInstalled && hasLibraryFiles(lib));
}

function getSourceLabel(lib: LibraryItem): string {
  if (lib.registrySource === 'arduino_registry' && !lib.installSource) return 'Arduino Registry';
  if (lib.registrySource === 'platformio_registry' && !lib.installSource) return 'PlatformIO Registry';
  switch (lib.installSource) {
    case 'builtin':
      return 'Built-in';
    case 'turbo_lib':
      return 'IDE Folder';
    case 'local_zip':
      return 'Local ZIP';
    case 'platformio':
      return 'PlatformIO';
    case 'arduino_registry':
      return 'Arduino Registry';
    case 'platformio_registry':
      return 'PlatformIO Registry';
    default:
      return 'Registry';
  }
}

function scoreLibraryMatch(lib: LibraryItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;
  const nameLow = lib.name.toLowerCase();
  const specLow = (lib.packageSpec || '').toLowerCase();
  const authorLow = lib.author.toLowerCase();
  const descLow = lib.description.toLowerCase();
  const normName = nameLow.replace(/[\s_-]+/g, '');
  const normQ = q.replace(/[\s_-]+/g, '');
  const tokens = q.split(/[\s_-]+/).filter(Boolean);

  let score = 0;
  if (nameLow === q || normName === normQ) score += 1000;
  else if (nameLow.startsWith(q) || normName.startsWith(normQ)) score += 720;
  else if (nameLow.includes(q) || normName.includes(normQ)) score += 480;
  else if (tokens.length > 0 && tokens.every((t) => nameLow.includes(t))) score += 340;
  else if (specLow.includes(q) || authorLow.includes(q)) score += 200;
  else if (tokens.length > 0 && tokens.every((t) => `${nameLow} ${specLow} ${authorLow} ${descLow}`.includes(t))) score += 120;
  else if (descLow.includes(q)) score += 60;
  else if (lib.registrySource) score += 30;

  if (lib.isInstalled) score += 15;
  return score;
}

export const LibraryManager: React.FC = () => {
  const {
    libraries,
    onlineLibraries,
    onlineSearching,
    onlineSearchQuery,
    onlineWarnings,
    getLibraryExamples,
    installLibrary,
    uninstallLibrary,
    loadLibraries,
    searchOnlineLibraries,
    setLibraryVersion,
    loadLibraryVersions,
    installZipLibrary,
    installGitLibrary,
    projectPath,
  } = useProjectStore(
    useShallow((s) => ({
      libraries: s.libraries,
      onlineLibraries: s.onlineLibraries,
      onlineSearching: s.onlineSearching,
      onlineSearchQuery: s.onlineSearchQuery,
      onlineWarnings: s.onlineWarnings,
      getLibraryExamples: s.getLibraryExamples,
      installLibrary: s.installLibrary,
      uninstallLibrary: s.uninstallLibrary,
      loadLibraries: s.loadLibraries,
      searchOnlineLibraries: s.searchOnlineLibraries,
      setLibraryVersion: s.setLibraryVersion,
      loadLibraryVersions: s.loadLibraryVersions,
      installZipLibrary: s.installZipLibrary,
      installGitLibrary: s.installGitLibrary,
      projectPath: s.projectPath,
    }))
  );
  const { openFileFromDisk, openFiles, activeFilePath, updateFileContent } = useEditorStore(
    useShallow((s) => ({
      openFileFromDisk: s.openFileFromDisk,
      openFiles: s.openFiles,
      activeFilePath: s.activeFilePath,
      updateFileContent: s.updateFileContent,
    }))
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [registryProvider, setRegistryProvider] = useState<RegistryProviderFilter>('all');
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('installed');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [showGithubInput, setShowGithubInput] = useState(false);
  const [githubUrl, setGithubUrl] = useState('');
  const [isCloningGit, setIsCloningGit] = useState(false);
  const [isInstallingZip, setIsInstallingZip] = useState(false);
  const [uninstallingId, setUninstallingId] = useState<string | null>(null);
  const [expandedExamplesId, setExpandedExamplesId] = useState<string | null>(null);
  const [examplesByLibrary, setExamplesByLibrary] = useState<Record<string, LibraryExample[]>>({});
  const [loadingExamplesId, setLoadingExamplesId] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState({ installed: true, catalog: true });

  useEffect(() => {
    void loadLibraries();
    // Pre-warm Arduino & PlatformIO online registries on open so typing gives instant results
    if (onlineLibraries.length === 0 && !searchQuery.trim()) {
      void searchOnlineLibraries({ query: '', source: 'all', limit: 25 });
    }
  }, [projectPath, loadLibraries]);

  // Real-time search across Arduino Library Registry & PlatformIO Registry as user types
  useEffect(() => {
    const trimmed = searchQuery.trim();
    const shouldQueryOnline =
      sourceFilter === 'online' ||
      trimmed.length >= 2 ||
      (trimmed === '' && onlineSearchQuery !== '');
    if (!shouldQueryOnline) return;

    const timer = window.setTimeout(() => {
      void searchOnlineLibraries({
        query: trimmed,
        source: registryProvider,
        limit: 30,
      });
    }, trimmed.length > 0 ? 200 : 0);

    return () => window.clearTimeout(timer);
  }, [searchQuery, sourceFilter, registryProvider, onlineSearchQuery, searchOnlineLibraries]);

  const isLocalZipLibrary = (lib: LibraryItem) => {
    const sources = lib.installSources || (lib.installSource ? [lib.installSource] : []);
    return sources.includes('local_zip');
  };

  const counts = useMemo(
    () => ({
      all: libraries.length,
      installed: libraries.filter((l) => isLibraryInstalled(l)).length,
      online: onlineLibraries.length,
      zip: libraries.filter((l) => isLocalZipLibrary(l)).length,
      builtin: libraries.filter((l) => l.installSource === 'builtin').length,
    }),
    [libraries, onlineLibraries.length]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const baseSource =
      sourceFilter === 'online'
        ? onlineLibraries
        : q.length >= 2 && (sourceFilter === 'all' || !sourceFilter)
          ? (() => {
              const merged = [...libraries];
              const seen = new Set(libraries.map((l) => `${l.name.toLowerCase()}|${(l.packageSpec || '').toLowerCase()}`));
              for (const remote of onlineLibraries) {
                const key = `${remote.name.toLowerCase()}|${(remote.packageSpec || '').toLowerCase()}`;
                const dupByName = libraries.some(
                  (l) =>
                    l.name.toLowerCase() === remote.name.toLowerCase() &&
                    (l.isInstalled || l.packageSpec?.toLowerCase() === remote.packageSpec?.toLowerCase())
                );
                if (!seen.has(key) && !dupByName) {
                  merged.push(remote);
                }
              }
              return merged;
            })()
          : libraries;

    const list = baseSource.filter((lib) => {
      if (sourceFilter === 'online') {
        if (registryProvider !== 'all' && lib.registrySource !== registryProvider) return false;
      } else if (sourceFilter === 'installed') {
        if (!isLibraryInstalled(lib)) return false;
      } else if (sourceFilter === 'zip') {
        if (!isLocalZipLibrary(lib)) return false;
      } else if (sourceFilter === 'builtin') {
        if (lib.installSource !== 'builtin') return false;
      }

      if (topicFilter !== 'all' && getTopic(lib) !== topicFilter) return false;

      if (!q) return true;
      // Remote registry search already ranked online matches on the server; keep them even if matched via tags/headers
      if (lib.registrySource && (sourceFilter === 'online' || q.length >= 2)) {
        if (registryProvider !== 'all' && lib.registrySource !== registryProvider) return false;
        return true;
      }

      const tokens = q.split(/[\s_-]+/).filter(Boolean);
      const haystack = [
        lib.name,
        lib.description,
        lib.author,
        lib.packageSpec || '',
        lib.category || '',
        ...(lib.keywords || []),
        ...(lib.headers || []),
      ]
        .join(' ')
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });

    if (q) {
      return [...list].sort((a, b) => {
        const scoreDiff = scoreLibraryMatch(b, q) - scoreLibraryMatch(a, q);
        if (scoreDiff !== 0) return scoreDiff;
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      });
    }

    if (sourceFilter === 'online') {
      return list;
    }

    return [...list].sort((a, b) => {
      const aInstalled = isLibraryInstalled(a);
      const bInstalled = isLibraryInstalled(b);
      if (sortMode === 'installed' && aInstalled !== bInstalled) {
        return aInstalled ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [libraries, onlineLibraries, searchQuery, sourceFilter, registryProvider, topicFilter, sortMode]);

  const installedItems = useMemo(() => filtered.filter((l) => isLibraryInstalled(l)), [filtered]);
  const catalogItems = useMemo(() => filtered.filter((l) => !isLibraryInstalled(l)), [filtered]);

  const handleInstallZip = async () => {
    setIsInstallingZip(true);
    try {
      const res = await installZipLibrary();
      if (res && res.success) {
        notificationService.success(`Installed library "${res.name}" v${res.version}!`);
      } else if (res && !res.canceled) {
        notificationService.error(res.error || 'Failed to install ZIP library');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    } finally {
      setIsInstallingZip(false);
    }
  };

  const handleInstallGit = async () => {
    if (!githubUrl || !githubUrl.trim()) {
      notificationService.error('Please enter a GitHub repository URL');
      return;
    }
    setIsCloningGit(true);
    try {
      const res = await installGitLibrary(githubUrl.trim());
      if (res && res.success) {
        notificationService.success(`Installed "${res.name}" v${res.version} from GitHub!`);
        setGithubUrl('');
        setShowGithubInput(false);
      } else {
        notificationService.error(res?.error || 'Failed to install library from GitHub');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    } finally {
      setIsCloningGit(false);
    }
  };

  const handleInstall = async (lib: LibraryItem, version?: string) => {
    setInstallingId(lib.id);
    try {
      const res = await installLibrary(lib.id, version, lib);
      if (res && res.success) {
        notificationService.success(`Installed ${lib.name} v${version || lib.version || 'latest'}!`);
      } else {
        notificationService.error(res?.error || 'Installation failed');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    } finally {
      setInstallingId(null);
    }
  };

  const handleUninstall = async (lib: LibraryItem) => {
    setUninstallingId(lib.id);
    try {
      const res = await uninstallLibrary(lib.id, lib);
      if (res && res.success) {
        notificationService.info(`Uninstalled ${lib.name}`);
      } else {
        notificationService.error(res?.error || 'Uninstall failed');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    } finally {
      setUninstallingId(null);
    }
  };

  const handleInsertInclude = (lib: LibraryItem) => {
    const header = resolveLibraryHeader(lib);
    const includeLine = `#include <${header}>`;

    void writeClipboardText(includeLine);

    const activeFile = openFiles.find((f) => f.path === activeFilePath);
    if (activeFile && /\.(cpp|c|ino|h|hpp)$/i.test(activeFile.path)) {
      if (activeFile.content.includes(includeLine)) {
        notificationService.info(`${includeLine} is already in ${activeFile.name} (copied to clipboard)`);
        return;
      }
      const lines = activeFile.content.split(/\r?\n/);
      let insertIdx = 0;
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*#include\b/.test(lines[i])) insertIdx = i + 1;
      }
      lines.splice(insertIdx, 0, includeLine);
      updateFileContent(activeFile.path, lines.join('\n'));
      notificationService.success(`Added ${includeLine} to ${activeFile.name}`);
      return;
    }

    notificationService.success(`Copied ${includeLine} to clipboard`);
  };

  const handleShowExamples = async (lib: LibraryItem) => {
    if (expandedExamplesId === lib.id) {
      setExpandedExamplesId(null);
      return;
    }

    setExpandedExamplesId(lib.id);
    setLoadingExamplesId(lib.id);
    try {
      const res = await getLibraryExamples({
        id: lib.id,
        name: lib.name,
        packageSpec: lib.packageSpec,
      });
      if (res.success) {
        setExamplesByLibrary((current) => ({ ...current, [lib.id]: res.examples || [] }));
      } else {
        setExpandedExamplesId((current) => (current === lib.id ? null : current));
        notificationService.error(res.error || `Unable to load examples for ${lib.name}`);
      }
    } catch (err: any) {
      setExpandedExamplesId((current) => (current === lib.id ? null : current));
      notificationService.error(err.message || `Unable to load examples for ${lib.name}`);
    } finally {
      setLoadingExamplesId((current) => (current === lib.id ? null : current));
    }
  };

  const handleOpenExample = async (example: LibraryExample) => {
    await openFileFromDisk(example.path);
  };

  const renderLibraryCard = (lib: LibraryItem) => {
    const versionsList = lib.versions && lib.versions.length > 0 ? lib.versions : [lib.version];
    const activeVersion = lib.selectedVersion || lib.installedVersion || lib.version;
    const isConfiguredOnly = Boolean(lib.isInstalled && !hasLibraryFiles(lib));
    const isInstalled = isLibraryInstalled(lib);
    const isVersionMatch = isInstalled && (!lib.installedVersion || lib.installedVersion === activeVersion);
    const isBuiltin = lib.installSource === 'builtin';

    return (
      <article
        key={lib.id}
        aria-label={lib.name}
        className={`lib-card ${isInstalled ? 'is-installed' : ''}`}
      >
        {/* Top Row: Name + Badges */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--text-primary)' }}>
                {lib.name}
              </span>
              <span className="lib-badge">v{lib.installedVersion || lib.version}</span>
              <span className="lib-badge is-source">{getSourceLabel(lib)}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
              <span>By {lib.author}</span>
              {lib.packageSpec && !lib.packageSpec.startsWith('builtin/') && (
                <>
                  <span>·</span>
                  <span style={{ fontFamily: 'var(--font-code)' }}>{lib.packageSpec}</span>
                </>
              )}
              {lib.homepage && (
                <a
                  href={lib.homepage}
                  target="_blank"
                  rel="noreferrer"
                  title={`Open documentation: ${lib.homepage}`}
                  style={{ color: 'var(--accent-bright)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                >
                  <ExternalLink size={10} />
                </a>
              )}
            </div>
          </div>

          {isConfiguredOnly && !isBuiltin && (
            <span
              className="lib-badge"
              title="Listed in platformio.ini but library files are not installed yet"
            >
              Configured
            </span>
          )}
          {isInstalled && isVersionMatch && (
            <span className="lib-badge is-installed">
              <Check size={10} /> Installed
            </span>
          )}
        </div>

        {/* Description */}
        <p style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: '1.45', margin: 0 }}>
          {lib.description}
        </p>

        {/* Action Bar */}
        <div className="lib-action-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <label htmlFor={`ver-${lib.id}`} style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
              Ver:
            </label>
            <select
              id={`ver-${lib.id}`}
              aria-label={`Version for ${lib.name}`}
              value={activeVersion}
              disabled={isBuiltin}
              onFocus={() => {
                if (!isBuiltin && versionsList.length <= 1) {
                  void loadLibraryVersions(lib);
                }
              }}
              onMouseEnter={() => {
                if (!isBuiltin && versionsList.length <= 1) {
                  void loadLibraryVersions(lib);
                }
              }}
              onChange={(e) => setLibraryVersion(lib.id, e.target.value)}
              style={{
                height: '24px',
                padding: '0 6px',
                fontSize: '11px',
                maxWidth: '106px',
              }}
            >
              {versionsList.map((ver) => (
                <option key={ver} value={ver}>
                  v{ver}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="ghost"
              title={`Insert #include <${resolveLibraryHeader(lib)}> into active editor`}
              icon={<Code2 size={11} />}
              onClick={() => handleInsertInclude(lib)}
            >
              #include
            </Button>

            {isInstalled && (
              <Button
                size="sm"
                variant="ghost"
                title="Browse bundled examples"
                icon={
                  loadingExamplesId === lib.id ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <BookOpen size={11} />
                  )
                }
                disabled={loadingExamplesId === lib.id}
                onClick={() => void handleShowExamples(lib)}
              >
                {expandedExamplesId === lib.id ? 'Hide' : 'Examples'}
              </Button>
            )}

            {!isBuiltin && (
              <>
                {!isInstalled ? (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={
                      installingId === lib.id ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Download size={11} />
                      )
                    }
                    disabled={installingId === lib.id}
                    onClick={() => void handleInstall(lib, activeVersion)}
                  >
                    {installingId === lib.id ? 'Installing...' : 'Install'}
                  </Button>
                ) : !isVersionMatch ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<ArrowUpDown size={11} />}
                    disabled={installingId === lib.id}
                    onClick={() => void handleInstall(lib, activeVersion)}
                  >
                    Switch v{activeVersion}
                  </Button>
                ) : null}

                {(isInstalled || isConfiguredOnly) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={uninstallingId === lib.id}
                    disabled={uninstallingId === lib.id || installingId === lib.id}
                    title={`Uninstall ${lib.name}`}
                    onClick={() => void handleUninstall(lib)}
                  >
                    <Trash2 size={12} color="var(--error)" />
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Expandable Examples Drawer */}
        {isInstalled && expandedExamplesId === lib.id && (
          <div
            style={{
              borderTop: '1px solid var(--border-secondary)',
              paddingTop: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Bundled Examples
            </span>
            {(examplesByLibrary[lib.id] || []).length === 0 && loadingExamplesId !== lib.id ? (
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                No bundled Arduino examples found for this library.
              </span>
            ) : (
              (examplesByLibrary[lib.id] || []).map((example) => (
                <button
                  key={example.path}
                  type="button"
                  onClick={() => void handleOpenExample(example)}
                  title={`Open ${example.path}`}
                  style={{
                    padding: '4px 8px',
                    border: '1px solid var(--border-secondary)',
                    borderRadius: '4px',
                    background: 'var(--bg-hover)',
                    color: 'var(--text-primary)',
                    fontSize: '11px',
                    textAlign: 'left',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    minWidth: 0,
                  }}
                >
                  <FileCode size={12} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{example.name}</span>
                </button>
              ))
            )}
          </div>
        )}
      </article>
    );
  };

  const sourceTabs: Array<{ id: SourceFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'online', label: 'Online', count: counts.online },
    { id: 'installed', label: 'Installed', count: counts.installed },
    { id: 'zip', label: 'ZIP', count: counts.zip },
    { id: 'builtin', label: 'Core', count: counts.builtin },
  ];

  const registryProviderTabs: Array<{ id: RegistryProviderFilter; label: string }> = [
    { id: 'all', label: 'Arduino + PlatformIO' },
    { id: 'arduino_registry', label: 'Arduino Registry' },
    { id: 'platformio_registry', label: 'PlatformIO Site' },
  ];

  const topicTabs: Array<{ id: TopicFilter; label: string }> = [
    { id: 'all', label: 'All Topics' },
    { id: 'connectivity', label: 'WiFi & IoT' },
    { id: 'sensors', label: 'Sensors' },
    { id: 'display', label: 'Displays & LEDs' },
    { id: 'core', label: 'Data & Core' },
  ];

  const showGroupedSections = sourceFilter === 'all' && !searchQuery.trim() && topicFilter === 'all';

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader
        title="LIBRARY MANAGER"
        badge={`${counts.installed} active`}
        actions={
          <>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={async () => {
                const res = await (window as any).ideBackend?.library?.openFolder?.();
                if (res && !res.success) {
                  notificationService.error(res.error || 'Unable to open shared libraries folder');
                }
              }}
              title="Open shared Turbo IDE libraries folder"
            >
              <FolderOpen size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => void openFileFromDisk('platformio.ini')}
              title="Open platformio.ini dependencies"
            >
              <FileCode size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => {
                void loadLibraries();
                if (sourceFilter === 'online' || searchQuery.trim().length >= 2) {
                  void searchOnlineLibraries({
                    query: searchQuery.trim(),
                    source: registryProvider,
                    forceRefresh: true,
                  });
                }
              }}
              title="Refresh local libraries & online registry index"
            >
              <RefreshCw size={13} className={onlineSearching ? 'animate-spin' : ''} />
            </button>
          </>
        }
      />

      {/* Structured Search, Import & Filter Controls */}
      <div className="lib-toolbar-stack">
        {/* Quick Import / Config Bar */}
        <div className="lib-quick-actions">
          <button
            type="button"
            disabled={isInstallingZip}
            className="lib-quick-btn"
            onClick={() => void handleInstallZip()}
            title="Install library from .ZIP archive"
          >
            <FileArchive size={13} color="var(--accent-primary)" />
            <span>{isInstallingZip ? 'Adding...' : 'Add .ZIP'}</span>
          </button>
          <button
            type="button"
            className={`lib-quick-btn ${showGithubInput ? 'is-active' : ''}`}
            onClick={() => setShowGithubInput((v) => !v)}
            title="Install library directly from GitHub URL"
          >
            <Github size={13} color="var(--accent-primary)" />
            <span>GitHub</span>
          </button>
          <button
            type="button"
            className="lib-quick-btn"
            onClick={() => void openFileFromDisk('platformio.ini')}
            title="View & edit lib_deps in platformio.ini"
          >
            <FileCode size={13} color="var(--accent-primary)" />
            <span>lib_deps</span>
          </button>
        </div>

        {/* GitHub URL Import Drawer */}
        {showGithubInput && (
          <div
            style={{
              padding: '8px',
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--accent-primary)',
              borderRadius: 'var(--radius-small)',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label htmlFor="lib-github-url" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Install from GitHub Repository
              </label>
              <button
                type="button"
                className="sidebar-icon-action"
                onClick={() => setShowGithubInput(false)}
                title="Close"
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: '4px' }}>
              <input
                id="lib-github-url"
                type="text"
                placeholder="https://github.com/owner/library"
                value={githubUrl}
                disabled={isCloningGit}
                onChange={(e) => setGithubUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleInstallGit();
                  if (e.key === 'Escape') setShowGithubInput(false);
                }}
                style={{ flex: 1, minWidth: 0, fontSize: '11.5px', height: '26px', padding: '0 8px' }}
              />
              <Button
                size="sm"
                variant="primary"
                disabled={isCloningGit || !githubUrl.trim()}
                icon={isCloningGit ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
                onClick={() => void handleInstallGit()}
              >
                {isCloningGit ? 'Cloning...' : 'Add'}
              </Button>
            </div>
          </div>
        )}

        {/* Search & Sort Row */}
        <div className="lib-search-row">
          <div className="lib-search-box">
            <Search size={13} className="lib-search-icon" />
            <input
              type="text"
              aria-label="Search libraries"
              placeholder="Search Arduino & PlatformIO registries..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  void searchOnlineLibraries({
                    query: searchQuery.trim(),
                    source: registryProvider,
                  });
                }
                if (e.key === 'Escape') setSearchQuery('');
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="lib-search-clear"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <button
            type="button"
            className="lib-quick-btn"
            style={{ width: 'auto', padding: '0 8px' }}
            title={sortMode === 'installed' ? 'Sorted: Installed first (click for A-Z)' : 'Sorted: A-Z (click for Installed first)'}
            onClick={() => setSortMode((m) => (m === 'installed' ? 'az' : 'installed'))}
          >
            <ArrowUpDown size={12} />
            <span>{sortMode === 'installed' ? 'Active' : 'A–Z'}</span>
          </button>
        </div>

        {/* Source / Status Filter Pills */}
        <div className="lib-pill-strip" role="tablist" aria-label="Library source filter">
          {sourceTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={sourceFilter === tab.id}
              className={`lib-pill ${sourceFilter === tab.id ? 'is-active' : ''}`}
              onClick={() => setSourceFilter(tab.id)}
            >
              <span>{tab.label}</span>
              {(tab.count > 0 || tab.id !== 'online') && (
                <span style={{ opacity: 0.8, fontSize: '10px' }}>({tab.count})</span>
              )}
            </button>
          ))}
        </div>

        {(sourceFilter === 'online' || searchQuery.trim().length >= 2) && (
          <div className="lib-pill-strip" aria-label="Online registry source filter">
            {registryProviderTabs.map((provider) => (
              <button
                key={provider.id}
                type="button"
                className={`lib-pill ${registryProvider === provider.id ? 'is-active' : ''}`}
                style={{ fontSize: '10.5px', padding: '2px 7px' }}
                onClick={() => setRegistryProvider(provider.id)}
              >
                {provider.label}
              </button>
            ))}
          </div>
        )}

        {/* Topic / Category Pills */}
        <div className="lib-pill-strip" aria-label="Library category filter">
          {topicTabs.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className={`lib-pill ${topicFilter === topic.id ? 'is-active' : ''}`}
              style={{ fontSize: '10.5px', padding: '2px 7px' }}
              onClick={() => setTopicFilter(topic.id)}
            >
              {topic.label}
            </button>
          ))}
        </div>
      </div>

      {/* Library List Area */}
      <div className="sidebar-panel-scroll">
        {onlineSearching && (
          <div
            style={{
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              fontSize: '11.5px',
              color: 'var(--accent-bright)',
              borderBottom: '1px solid var(--border-secondary)',
            }}
          >
            <Loader2 size={13} className="animate-spin" />
            <span>Searching Arduino &amp; PlatformIO online registries...</span>
          </div>
        )}
        {onlineWarnings.length > 0 && (sourceFilter === 'online' || searchQuery.trim().length >= 2) && (
          <div
            style={{
              padding: '6px 12px',
              fontSize: '10.5px',
              color: 'var(--warning)',
              borderBottom: '1px solid var(--border-secondary)',
            }}
          >
            {onlineWarnings.join(' · ')}
          </div>
        )}
        {filtered.length === 0 ? (
          <div
            style={{
              padding: '28px 16px',
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>
              {onlineSearching
                ? 'Searching Arduino & PlatformIO online registries...'
                : 'No libraries match your current filters.'}
            </span>
            {searchQuery.trim() && sourceFilter !== 'all' && sourceFilter !== 'online' && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setSourceFilter('online');
                  setTopicFilter('all');
                }}
              >
                Search Online for &ldquo;{searchQuery.trim()}&rdquo;
              </Button>
            )}
            {(searchQuery || sourceFilter !== 'all' || topicFilter !== 'all') && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setSourceFilter('all');
                  setTopicFilter('all');
                }}
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : showGroupedSections ? (
          <div>
            {/* Installed Group */}
            <button
              type="button"
              className="lib-section-header"
              onClick={() => setOpenGroups((g) => ({ ...g, installed: !g.installed }))}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                {openGroups.installed ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                Installed &amp; Active
              </span>
              <span className="sidebar-view-header-badge">{installedItems.length}</span>
            </button>
            {openGroups.installed && (
              <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {installedItems.map(renderLibraryCard)}
              </div>
            )}

            {/* Available Registry Group */}
            <button
              type="button"
              className="lib-section-header"
              onClick={() => setOpenGroups((g) => ({ ...g, catalog: !g.catalog }))}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                {openGroups.catalog ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                Available Catalog
              </span>
              <span className="sidebar-view-header-badge">{catalogItems.length}</span>
            </button>
            {openGroups.catalog && (
              <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {catalogItems.map(renderLibraryCard)}
              </div>
            )}
          </div>
        ) : (
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {filtered.map(renderLibraryCard)}
          </div>
        )}
      </div>
    </div>
  );
};
