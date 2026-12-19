import React, { useEffect, useMemo, useState } from 'react';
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

interface LibraryExample {
  name: string;
  path: string;
}

type SourceFilter = 'all' | 'installed' | 'registry' | 'zip' | 'arduino' | 'builtin';
type TopicFilter = 'all' | 'connectivity' | 'sensors' | 'display' | 'core';
type SortMode = 'installed' | 'az';

const HEADER_HINTS: Record<string, string> = {
  arduinojson: 'ArduinoJson.h',
  pubsubclient: 'PubSubClient.h',
  adafruit_neopixel: 'Adafruit_NeoPixel.h',
  dht_sensor: 'DHT.h',
  adafruit_sensor: 'Adafruit_Sensor.h',
  adafruit_gfx: 'Adafruit_GFX.h',
  adafruit_ssd1306: 'Adafruit_SSD1306.h',
  fastled: 'FastLED.h',
  liquidcrystal_i2c: 'LiquidCrystal_I2C.h',
  espasyncwebserver: 'ESPAsyncWebServer.h',
  asynctcp: 'AsyncTCP.h',
  tft_espi: 'TFT_eSPI.h',
  bounce2: 'Bounce2.h',
  esp32_ble: 'BLEDevice.h',
  servo: 'Servo.h',
  freertos: 'freertos/FreeRTOS.h',
  wire: 'Wire.h',
  wifi: 'WiFi.h',
};

function getHeaderName(lib: LibraryItem): string {
  if (HEADER_HINTS[lib.id]) return HEADER_HINTS[lib.id];
  const base = (lib.packageSpec?.split('/').pop() || lib.name)
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `${base || 'Library'}.h`;
}

function getTopic(lib: LibraryItem): Exclude<TopicFilter, 'all'> {
  const hay = `${lib.id} ${lib.name} ${lib.description}`.toLowerCase();
  if (/(wifi|mqtt|pubsub|webserver|asynctcp|ble|bluetooth|http|socket)/.test(hay)) {
    return 'connectivity';
  }
  if (/(oled|lcd|tft|display|gfx|ssd1306|neopixel|fastled|led)/.test(hay)) {
    return 'display';
  }
  if (/(sensor|dht|mpu|i2c|wire|bounce|button)/.test(hay)) {
    return 'sensors';
  }
  return 'core';
}

function getSourceLabel(lib: LibraryItem): string {
  switch (lib.installSource) {
    case 'builtin':
      return 'Built-in';
    case 'local_zip':
      return 'Local ZIP';
    case 'arduino':
      return 'Arduino IDE';
    case 'platformio':
      return 'PlatformIO';
    default:
      return 'Registry';
  }
}

export const LibraryManager: React.FC = () => {
  const {
    libraries,
    getLibraryExamples,
    installLibrary,
    uninstallLibrary,
    loadLibraries,
    setLibraryVersion,
    installZipLibrary,
    installGitLibrary,
    projectPath,
  } = useProjectStore();
  const { openFileFromDisk, openFiles, activeFilePath, updateFileContent } = useEditorStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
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
  }, [projectPath, loadLibraries]);

  const counts = useMemo(
    () => ({
      all: libraries.length,
      installed: libraries.filter((l) => l.isInstalled).length,
      registry: libraries.filter((l) => !l.isInstalled).length,
      zip: libraries.filter((l) => l.installSource === 'local_zip').length,
      arduino: libraries.filter((l) => l.installSource === 'arduino').length,
      builtin: libraries.filter((l) => l.installSource === 'builtin').length,
    }),
    [libraries]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = libraries.filter((lib) => {
      const matchesQuery =
        !q ||
        lib.name.toLowerCase().includes(q) ||
        lib.description.toLowerCase().includes(q) ||
        lib.author.toLowerCase().includes(q) ||
        (lib.packageSpec && lib.packageSpec.toLowerCase().includes(q));

      if (!matchesQuery) return false;
      if (topicFilter !== 'all' && getTopic(lib) !== topicFilter) return false;

      if (sourceFilter === 'installed') return lib.isInstalled;
      if (sourceFilter === 'registry') return !lib.isInstalled;
      if (sourceFilter === 'zip') return lib.installSource === 'local_zip';
      if (sourceFilter === 'arduino') return lib.installSource === 'arduino';
      if (sourceFilter === 'builtin') return lib.installSource === 'builtin';
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'installed' && a.isInstalled !== b.isInstalled) {
        return a.isInstalled ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [libraries, searchQuery, sourceFilter, topicFilter, sortMode]);

  const installedItems = useMemo(() => filtered.filter((l) => l.isInstalled), [filtered]);
  const catalogItems = useMemo(() => filtered.filter((l) => !l.isInstalled), [filtered]);

  const handleInstallZip = async () => {
    setIsInstallingZip(true);
    try {
      const res = await installZipLibrary();
      if (res && res.success) {
        notificationService.success(`Installed library "${res.name}" v${res.version} into lib/!`);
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

  const handleInstall = async (libId: string, version?: string) => {
    setInstallingId(libId);
    try {
      const res = await installLibrary(libId, version);
      if (res && res.success) {
        notificationService.success(`Installed ${libId} v${version || 'latest'}!`);
      } else {
        notificationService.error(res?.error || 'Installation failed');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    } finally {
      setInstallingId(null);
    }
  };

  const handleUninstall = async (libId: string, name: string) => {
    setUninstallingId(libId);
    try {
      const res = await uninstallLibrary(libId);
      if (res && res.success) {
        notificationService.info(`Uninstalled ${name}`);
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
    const header = getHeaderName(lib);
    const includeLine = `#include <${header}>`;

    try {
      void navigator.clipboard?.writeText(includeLine);
    } catch {
      // Ignore clipboard failure in headless environments
    }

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
        notificationService.error(res.error || `Unable to load examples for ${lib.name}`);
      }
    } catch (err: any) {
      notificationService.error(err.message || `Unable to load examples for ${lib.name}`);
    } finally {
      setLoadingExamplesId(null);
    }
  };

  const handleOpenExample = async (example: LibraryExample) => {
    await openFileFromDisk(example.path);
  };

  const renderLibraryCard = (lib: LibraryItem) => {
    const versionsList = lib.versions && lib.versions.length > 0 ? lib.versions : [lib.version];
    const activeVersion = lib.selectedVersion || lib.installedVersion || lib.version;
    const isInstalled = lib.isInstalled;
    const isVersionMatch = isInstalled && (!lib.installedVersion || lib.installedVersion === activeVersion);
    const isBuiltin = lib.installSource === 'builtin';
    const isLocalZip = lib.installSource === 'local_zip';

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
                  style={{ color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                >
                  <ExternalLink size={10} />
                </a>
              )}
            </div>
          </div>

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
              disabled={isBuiltin || isLocalZip}
              onChange={(e) => setLibraryVersion(lib.id, e.target.value)}
              style={{
                height: '24px',
                padding: '0 6px',
                fontSize: '11px',
                maxWidth: '94px',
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
              title={`Insert #include <${getHeaderName(lib)}> into active editor`}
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
                    onClick={() => void handleInstall(lib.id, activeVersion)}
                  >
                    {installingId === lib.id ? 'Installing...' : 'Install'}
                  </Button>
                ) : !isVersionMatch ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<ArrowUpDown size={11} />}
                    disabled={installingId === lib.id}
                    onClick={() => void handleInstall(lib.id, activeVersion)}
                  >
                    Switch v{activeVersion}
                  </Button>
                ) : null}

                {isInstalled && (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={uninstallingId === lib.id}
                    disabled={uninstallingId === lib.id || installingId === lib.id}
                    title={`Uninstall ${lib.name}`}
                    onClick={() => void handleUninstall(lib.id, lib.name)}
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
    { id: 'installed', label: 'Installed', count: counts.installed },
    { id: 'registry', label: 'Catalog', count: counts.registry },
    { id: 'zip', label: 'ZIP', count: counts.zip },
    { id: 'arduino', label: 'Arduino', count: counts.arduino },
    { id: 'builtin', label: 'Core', count: counts.builtin },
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
              onClick={() => void openFileFromDisk('platformio.ini')}
              title="Open platformio.ini dependencies"
            >
              <FileCode size={13} />
            </button>
            <button
              type="button"
              className="sidebar-icon-action"
              onClick={() => void loadLibraries()}
              title="Refresh libraries"
            >
              <RefreshCw size={13} />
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
              placeholder="Search name, author, or package..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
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
              <span style={{ opacity: 0.8, fontSize: '10px' }}>({tab.count})</span>
            </button>
          ))}
        </div>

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
            <span>No libraries match your current filters.</span>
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
