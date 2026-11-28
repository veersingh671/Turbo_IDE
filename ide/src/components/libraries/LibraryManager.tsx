import React, { useState, useEffect } from 'react';
import { Search, Library, Check, Download, Trash2, FileArchive, RefreshCw, ArrowUpDown, Github, Loader2, BookOpen } from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { LibraryItem } from '../../types/project';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

interface LibraryExample {
  name: string;
  path: string;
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
    projectName,
  } = useProjectStore();
  const { openFileFromDisk } = useEditorStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'installed' | 'zip' | 'arduino'>('all');
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [showGithubInput, setShowGithubInput] = useState(false);
  const [githubUrl, setGithubUrl] = useState('');
  const [isCloningGit, setIsCloningGit] = useState(false);
  const [expandedExamplesId, setExpandedExamplesId] = useState<string | null>(null);
  const [examplesByLibrary, setExamplesByLibrary] = useState<Record<string, LibraryExample[]>>({});
  const [loadingExamplesId, setLoadingExamplesId] = useState<string | null>(null);

  useEffect(() => {
    loadLibraries();
  }, [projectPath]);

  const filtered = libraries.filter((lib) => {
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      lib.name.toLowerCase().includes(q) ||
      lib.description.toLowerCase().includes(q) ||
      lib.author.toLowerCase().includes(q) ||
      (lib.packageSpec && lib.packageSpec.toLowerCase().includes(q));

    if (filter === 'installed') {
      return matchesQuery && lib.isInstalled;
    }
    if (filter === 'zip') {
      return matchesQuery && lib.installSource === 'local_zip';
    }
    if (filter === 'arduino') {
      return matchesQuery && lib.installSource === 'arduino';
    }
    return matchesQuery;
  });

  const handleInstallZip = async () => {
    try {
      const res = await installZipLibrary();
      if (res && res.success) {
        notificationService.success(`Installed library "${res.name}" v${res.version} into lib/!`);
      } else if (res && !res.canceled) {
        notificationService.error(res.error || 'Failed to install ZIP library');
      }
    } catch (err: any) {
      notificationService.error(err.message);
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
    try {
      const res = await uninstallLibrary(libId);
      if (res && res.success) {
        notificationService.info(`Uninstalled ${name}`);
      } else {
        notificationService.error(res?.error || 'Uninstall failed');
      }
    } catch (err: any) {
      notificationService.error(err.message);
    }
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: '10px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Library size={16} color="var(--accent-primary)" />
          <span className="text-sidebar-heading">LIBRARIES: {projectName}</span>
        </div>
        <button
          onClick={() => loadLibraries()}
          title="Refresh library status"
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-muted)',
            cursor: 'pointer',
            padding: '2px',
          }}
        >
          <RefreshCw size={12} />
        </button>
      </div>

      {/* Library Install Buttons Row (ZIP & GitHub) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px' }}>
        <button
          onClick={handleInstallZip}
          style={{
            padding: '6px 8px',
            backgroundColor: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            color: 'var(--text-primary)',
            fontSize: '11px',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            cursor: 'pointer',
          }}
          title="Install from downloaded .ZIP archive (Arduino standard)"
        >
          <FileArchive size={13} color="var(--accent-primary)" />
          Add .ZIP...
        </button>

        <button
          onClick={() => setShowGithubInput(!showGithubInput)}
          style={{
            padding: '6px 8px',
            backgroundColor: showGithubInput ? 'rgba(33, 150, 243, 0.15)' : 'rgba(255, 255, 255, 0.05)',
            border: showGithubInput ? '1px solid var(--accent-primary)' : '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            color: 'var(--text-primary)',
            fontSize: '11px',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '5px',
            cursor: 'pointer',
          }}
          title="Install directly from GitHub repository link"
        >
          <Github size={13} color="var(--accent-primary)" />
          From GitHub...
        </button>
      </div>

      {/* GitHub URL Install Box */}
      {showGithubInput && (
        <div
          style={{
            padding: '8px',
            marginBottom: '8px',
            backgroundColor: 'var(--bg-main)',
            border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-small)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <label style={{ fontSize: '10px', color: 'var(--text-secondary)', display: 'block' }}>
            Paste GitHub Repository Link:
          </label>
          <div style={{ display: 'flex', gap: '4px' }}>
            <input
              type="text"
              placeholder="e.g. https://github.com/bblanchon/ArduinoJson"
              value={githubUrl}
              disabled={isCloningGit}
              onChange={(e) => setGithubUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleInstallGit();
              }}
              style={{
                flex: 1,
                fontSize: '11px',
                padding: '4px 6px',
              }}
            />
            <Button
              size="sm"
              variant="primary"
              disabled={isCloningGit || !githubUrl.trim()}
              icon={isCloningGit ? <Loader2 size={11} className="animate-spin" /> : <Download size={11} />}
              onClick={handleInstallGit}
            >
              {isCloningGit ? 'Cloning...' : 'Install'}
            </Button>
          </div>
          <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>
            Automatically downloads, parses library.properties, and compiles with TurboEngine.
          </span>
        </div>
      )}

      {/* Search Input */}
      <div style={{ position: 'relative', marginBottom: '8px' }}>
        <input
          type="text"
          placeholder="Search Arduino & PlatformIO registry..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          style={{ width: '100%', paddingLeft: '26px' }}
        />
        <Search
          size={14}
          color="var(--text-muted)"
          style={{ position: 'absolute', left: '8px', top: '7px' }}
        />
      </div>

      {/* Filter Tabs */}
      <div style={{ display: 'flex', gap: '4px', marginBottom: '10px' }}>
        <button
          onClick={() => setFilter('all')}
          style={{
            flex: 1,
            padding: '4px 6px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'all' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'all' ? '#fff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Registry
        </button>
        <button
          onClick={() => setFilter('installed')}
          style={{
            flex: 1,
            padding: '4px 6px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'installed' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'installed' ? '#fff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Installed ({libraries.filter((l) => l.isInstalled).length})
        </button>
        <button
          onClick={() => setFilter('zip')}
          style={{
            flex: 1,
            padding: '4px 6px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'zip' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'zip' ? '#fff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          ZIP ({libraries.filter((l) => l.installSource === 'local_zip').length})
        </button>
        <button
          onClick={() => setFilter('arduino')}
          style={{
            flex: 1,
            padding: '4px 6px',
            fontSize: '11px',
            borderRadius: '3px',
            backgroundColor: filter === 'arduino' ? 'var(--accent-primary)' : 'var(--bg-hover)',
            color: filter === 'arduino' ? '#fff' : 'var(--text-secondary)',
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Arduino ({libraries.filter((l) => l.installSource === 'arduino').length})
        </button>
      </div>

      {/* Library Cards List */}
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
            No libraries found matching "{searchQuery}"
          </div>
        ) : (
          filtered.map((lib) => {
            const versionsList = lib.versions && lib.versions.length > 0 ? lib.versions : [lib.version];
            const activeVersion = lib.selectedVersion || lib.installedVersion || lib.version;
            const isInstalled = lib.isInstalled;
            const isVersionMatch = isInstalled && (!lib.installedVersion || lib.installedVersion === activeVersion);
            const isBuiltin = lib.installSource === 'builtin';
            const isLocalZip = lib.installSource === 'local_zip';

            return (
              <div
                key={lib.id}
                style={{
                  padding: '9px',
                  backgroundColor: 'var(--bg-main)',
                  border: isInstalled
                    ? '1px solid rgba(76, 175, 80, 0.3)'
                    : '1px solid var(--border-secondary)',
                  borderRadius: 'var(--radius-small)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                {/* Title & Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: '12px', color: 'var(--text-primary)' }}>
                      {lib.name}
                    </span>
                  </div>

                  {isInstalled && isVersionMatch && (
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        fontSize: '10px',
                        color: 'var(--success)',
                        fontWeight: 500,
                      }}
                    >
                      <Check size={11} /> Installed
                    </span>
                  )}
                </div>

                {/* Description */}
                <p style={{ fontSize: '11px', color: 'var(--text-secondary)', lineHeight: '1.35', margin: 0 }}>
                  {lib.description}
                </p>

                {/* Author */}
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>By {lib.author}</span>

                {/* Version Selector & Action Row (Arduino IDE Style) */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginTop: '2px',
                    paddingTop: '6px',
                    borderTop: '1px solid var(--border-secondary)',
                    gap: '6px',
                  }}
                >
                  {/* Version Picker */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1 }}>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Version:</span>
                    <select
                      value={activeVersion}
                      disabled={isBuiltin || isLocalZip}
                      onChange={(e) => setLibraryVersion(lib.id, e.target.value)}
                      style={{
                        padding: '2px 4px',
                        fontSize: '11px',
                        borderRadius: '3px',
                        backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-primary)',
                        flex: 1,
                        maxWidth: '100px',
                      }}
                    >
                      {versionsList.map((ver) => (
                        <option key={ver} value={ver}>
                          v{ver}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Install / Switch / Uninstall Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    {!isBuiltin && (
                      <>
                        {!isInstalled ? (
                          <Button
                            size="sm"
                            variant="primary"
                            icon={<Download size={11} />}
                            disabled={installingId === lib.id}
                            onClick={() => handleInstall(lib.id, activeVersion)}
                          >
                            Install
                          </Button>
                        ) : !isVersionMatch ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<ArrowUpDown size={11} />}
                            disabled={installingId === lib.id}
                            onClick={() => handleInstall(lib.id, activeVersion)}
                          >
                            Switch v{activeVersion}
                          </Button>
                        ) : null}

                        {isInstalled && (
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Uninstall library"
                            onClick={() => handleUninstall(lib.id, lib.name)}
                          >
                            <Trash2 size={12} color="var(--error)" />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {isInstalled && (
                  <div style={{ borderTop: '1px solid var(--border-secondary)', paddingTop: '6px' }}>
                    <button
                      onClick={() => handleShowExamples(lib)}
                      disabled={loadingExamplesId === lib.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '3px 0',
                        border: 'none',
                        background: 'none',
                        color: 'var(--accent-primary)',
                        fontSize: '11px',
                        cursor: loadingExamplesId === lib.id ? 'wait' : 'pointer',
                      }}
                    >
                      {loadingExamplesId === lib.id ? <Loader2 size={12} className="animate-spin" /> : <BookOpen size={12} />}
                      {loadingExamplesId === lib.id ? 'Loading examples...' : expandedExamplesId === lib.id ? 'Hide examples' : 'Examples'}
                    </button>
                    {expandedExamplesId === lib.id && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', padding: '4px 0 0 17px' }}>
                        {(examplesByLibrary[lib.id] || []).length === 0 && loadingExamplesId !== lib.id ? (
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                            No bundled Arduino examples found.
                          </span>
                        ) : (
                          (examplesByLibrary[lib.id] || []).map((example) => (
                            <button
                              key={example.path}
                              onClick={() => void handleOpenExample(example)}
                              title={`Open ${example.path}`}
                              style={{
                                padding: '3px 5px',
                                border: '1px solid var(--border-secondary)',
                                borderRadius: '3px',
                                background: 'var(--bg-hover)',
                                color: 'var(--text-secondary)',
                                fontSize: '10px',
                                textAlign: 'left',
                                cursor: 'pointer',
                              }}
                            >
                              {example.name}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
