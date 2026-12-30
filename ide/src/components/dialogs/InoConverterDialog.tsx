import React, { useState, useEffect } from 'react';
import {
  Cpu,
  FileCode,
  FolderInput,
  FolderPlus,
  Library,
  Check,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  X,
  RefreshCw,
  FileText,
  Layers,
  HelpCircle,
  Code2,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { Button } from '../common/Button';
import { notificationService } from '../../services/notificationService';

export const InoConverterDialog: React.FC = () => {
  const {
    inoConverterModalOpen,
    setInoConverterModalOpen,
    inoConverterInitialPath,
  } = useAppStore();
  const {
    convertInoSketch,
    analyzeInoSketch,
    boardConfig,
    projectPath,
    projectName: currentProjectName,
  } = useProjectStore();
  const { openFileFromDisk } = useEditorStore();

  const [sketchPath, setSketchPath] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Conversion form options
  const [targetEnv, setTargetEnv] = useState('esp32dev');
  const [asNewProject, setAsNewProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [autoAddLibraries, setAutoAddLibraries] = useState(true);
  const [autoCopyArduinoLibs, setAutoCopyArduinoLibs] = useState(true);
  const [importAccompanyingFiles, setImportAccompanyingFiles] = useState(true);
  const [isolateSketch, setIsolateSketch] = useState(false);

  // Selected libraries to install
  const [selectedLibHeaders, setSelectedLibHeaders] = useState<Record<string, boolean>>({});

  // Result state
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (inoConverterModalOpen) {
      setResult(null);
      setError(null);
      const currentTree = useProjectStore.getState().fileTree;
      const hasExistingProject = Boolean(projectPath) && currentTree.some((item) => item.name === 'platformio.ini');
      setAsNewProject(!hasExistingProject);
      const initial = inoConverterInitialPath || '';
      setSketchPath(initial);
      if (initial) {
        handleAnalyze(initial);
      } else {
        setAnalysis(null);
      }
    }
  }, [inoConverterModalOpen, inoConverterInitialPath, projectPath]);

  useEffect(() => {
    if (!analysis?.detectedLibraries) return;
    if (!asNewProject) return;
    setSelectedLibHeaders((prev) => {
      const next = { ...prev };
      for (const lib of analysis.detectedLibraries) {
        if (
          (lib.category === 'registry' || lib.category === 'managed_library' || lib.category === 'unknown') &&
          lib.status === 'already_installed'
        ) {
          next[lib.header] = true;
        }
      }
      return next;
    });
  }, [asNewProject, analysis]);

  const handleAnalyze = async (filePath: string) => {
    const cleanedPath = filePath.trim().replace(/^["']|["']$/g, '');
    if (!cleanedPath) return;
    setSketchPath(cleanedPath);
    setAnalyzing(true);
    setError(null);
    try {
      const res = await analyzeInoSketch(cleanedPath);
      if (res && res.success) {
        setAnalysis(res);
        const preferredEnv =
          !res.detectedBoardMatched && boardConfig.environment
            ? boardConfig.environment
            : res.detectedBoard || boardConfig.environment || 'esp32dev';
        setTargetEnv(preferredEnv);
        setProjectName(`${res.sketchName}_Project`);

        // Default all registry and managed_library libraries to selected
        const selection: Record<string, boolean> = {};
        if (res.detectedLibraries) {
          for (const lib of res.detectedLibraries) {
            selection[lib.header] = lib.selected !== false;
          }
        }
        setSelectedLibHeaders(selection);
      } else {
        setError(res?.error || 'Failed to analyze Arduino sketch');
      }
    } catch (err: any) {
      setError(err.message || 'Error inspecting sketch');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleBrowseSketch = async () => {
    const ide = (window as any).ideBackend;
    if (ide && ide.openSketchDialog) {
      const res = await ide.openSketchDialog();
      if (res && res.success && res.filePath) {
        setSketchPath(res.filePath);
        handleAnalyze(res.filePath);
      }
    }
  };

  const toggleLibrarySelection = (header: string) => {
    setSelectedLibHeaders((prev) => ({
      ...prev,
      [header]: !prev[header],
    }));
  };

  const handleConvert = async () => {
    if (!sketchPath) {
      setError('Please select an Arduino .ino sketch first.');
      return;
    }

    setConverting(true);
    setError(null);

    try {
      // Collect selected libraries
      const selectedLibs: any[] = [];
      if (analysis && analysis.detectedLibraries) {
        for (const lib of analysis.detectedLibraries) {
          if (selectedLibHeaders[lib.header]) {
            if (lib.category === 'registry' && lib.packageSpec) {
              selectedLibs.push(lib.packageSpec);
            } else if (lib.category === 'managed_library') {
              selectedLibs.push({
                libName: lib.name,
                localPath: lib.localPath,
              });
            } else if (lib.category === 'unknown') {
              selectedLibs.push({
                autoResolveHeader: lib.header,
              });
            }
          }
        }
      }

      const res = await convertInoSketch({
        inoPath: sketchPath.trim().replace(/^["']|["']$/g, ''),
        asNewProject,
        targetEnv,
        projectName: asNewProject ? projectName : undefined,
        selectedLibraries: selectedLibs,
        autoAddLibraries,
        autoCopyArduinoLibs,
        importAccompanyingFiles,
        isolateSketch,
      });

      if (res && res.success) {
        setResult(res);
        const configuredLibraries = res.librariesAddedToIni?.length || 0;
        const copiedLibraries = res.librariesCopiedToLib?.length || 0;
        const installedLibraries = res.librariesInstalledToLib?.length || 0;
        const totalLibs = configuredLibraries + copiedLibraries + installedLibraries;
        const libraryMessage = totalLibs > 0
          ? `Installed/configured ${totalLibs} libraries into project.`
          : 'No new libraries needed to be added.';
        notificationService.success(
          `Converted "${res.projectName}"! ${libraryMessage}`
        );
      } else {
        setError(res?.error || 'Conversion failed');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred during conversion');
    } finally {
      setConverting(false);
    }
  };

  const handleFinishAndOpen = async () => {
    setInoConverterModalOpen(false);
    await openFileFromDisk('src/main.cpp', { forceReload: true });
  };

  if (!inoConverterModalOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.74)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={() => setInoConverterModalOpen(false)}
    >
      <div
        style={{
          width: '700px',
          maxWidth: 'calc(100vw - 24px)',
          maxHeight: '90vh',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: 'var(--radius-medium)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.7)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-fadeIn"
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexShrink: 0,
            backgroundColor: 'var(--bg-panel)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, transparent)',
                color: 'var(--accent-bright)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Cpu size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Arduino Sketch (.ino) Converter &amp; Library Setup
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                Effortlessly convert Arduino sketches into Turbo IDE projects with automatic library resolution
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInoConverterModalOpen(false)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div
          style={{
            padding: '20px',
            overflowY: 'auto',
            overflowX: 'hidden',
            flex: 1,
            minHeight: 0,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Result view when conversion completes */}
          {result ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center', padding: '10px 0' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: 'color-mix(in srgb, var(--success) 15%, transparent)',
                  color: 'var(--success)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <CheckCircle2 size={32} />
              </div>

              <div style={{ textAlign: 'center', maxWidth: '100%' }}>
                <div style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Sketch Converted Successfully!
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px', wordBreak: 'break-word' }}>
                  {result.isNewProject
                    ? `New standalone project created at: ${result.projectDir}`
                    : `Active workspace updated with transpiled C++ and all dependencies`}
                </div>
              </div>

              {/* Summary Stats Box */}
              <div
                style={{
                  width: '100%',
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-primary)',
                  borderRadius: 'var(--radius-small)',
                  padding: '14px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '12px',
                  fontSize: '12px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Target Board:</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {result.boardProfile?.name || 'ESP32'}
                  </div>
                </div>

                <div style={{ minWidth: 0 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Function Prototypes:</span>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {result.prototypesExtracted} generated
                  </div>
                </div>

                <div style={{ minWidth: 0 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Auto-Installed in lib/:</span>
                  <div style={{ fontWeight: 600, color: 'var(--success)', marginTop: '2px' }}>
                    {(result.librariesInstalledToLib?.length || 0) + (result.librariesCopiedToLib?.length || 0)} ready
                  </div>
                </div>

                {result.librariesAddedToIni?.length > 0 && (
                  <div style={{ minWidth: 0 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Libraries in platformio.ini:</span>
                    <div style={{ fontWeight: 600, color: 'var(--info)', marginTop: '2px' }}>
                      {result.librariesAddedToIni.length} configured
                    </div>
                  </div>
                )}

                {result.libraryInstallWarnings?.length > 0 && (
                  <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                    <span style={{ color: 'var(--warning)', fontWeight: 600 }}>Could not auto-install (check name or internet):</span>
                    <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px', wordBreak: 'break-word' }}>
                      {result.libraryInstallWarnings.join(', ')}
                    </div>
                  </div>
                )}

                {result.accompanyingFilesImported?.length > 0 && (
                  <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Imported Sketch Files:</span>
                    <div style={{ fontWeight: 500, color: 'var(--text-primary)', marginTop: '2px', wordBreak: 'break-word' }}>
                      {result.accompanyingFilesImported.map((f: any) => f.name).join(', ')}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', width: '100%', marginTop: '10px' }}>
                <Button variant="primary" style={{ flex: '1 1 200px', height: '36px' }} onClick={handleFinishAndOpen}>
                  Open src/main.cpp in Editor
                </Button>
                <Button variant="secondary" style={{ height: '36px', padding: '0 18px' }} onClick={() => setResult(null)}>
                  Convert Another
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Step 1: Select Sketch */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                  Arduino Sketch File (.ino)
                </label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <div
                    style={{
                      flex: '1 1 240px',
                      minWidth: 0,
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <input
                      type="text"
                      value={sketchPath}
                      placeholder="Select .ino file or paste path..."
                      onChange={(e) => setSketchPath(e.target.value)}
                      onBlur={(e) => handleAnalyze(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAnalyze(e.currentTarget.value);
                        }
                      }}
                      style={{
                        width: '100%',
                        height: '34px',
                        padding: '4px 12px',
                        fontSize: '12px',
                        backgroundColor: 'var(--bg-main)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-small)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    icon={<FileCode size={14} />}
                    onClick={handleBrowseSketch}
                    style={{ height: '34px', fontSize: '12px', padding: '0 14px' }}
                  >
                    Browse...
                  </Button>
                </div>
              </div>

              {/* Loading inspection spinner */}
              {analyzing && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                  <RefreshCw size={14} className="animate-spin" />
                  Analyzing sketch dependencies, board compatibility, and structure...
                </div>
              )}

              {/* Error message */}
              {error && (
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--error) 10%, transparent)',
                    border: '1px solid color-mix(in srgb, var(--error) 35%, transparent)',
                    borderRadius: 'var(--radius-small)',
                    padding: '10px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    color: 'var(--error)',
                    fontSize: '12px',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              {/* Analysis Results View */}
              {analysis && (
                <>
                  {/* Multi-file Sketch Overview Card */}
                  <div
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 'var(--radius-small)',
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      fontSize: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--text-primary)', minWidth: 0 }}>
                        <Layers size={15} color="var(--accent-primary)" style={{ flexShrink: 0 }} />
                        <span style={{ wordBreak: 'break-word' }}>Sketch: {analysis.sketchName}</span>
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', flexShrink: 0 }}>
                        {analysis.lineCount} lines total
                      </span>
                    </div>

                    {/* Sibling INOs and accompanying files */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '2px' }}>
                      <span
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--info) 12%, transparent)',
                          color: 'var(--info)',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                        }}
                      >
                        Main: {analysis.sketchName}.ino
                      </span>

                      {analysis.siblingInos?.map((sib: any) => (
                        <span
                          key={sib.name}
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--accent-bright) 12%, transparent)',
                            color: 'var(--accent-bright)',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                          }}
                        >
                          Tab: {sib.name}
                        </span>
                      ))}

                      {analysis.accompanyingFiles?.map((acc: any) => (
                        <span
                          key={acc.name}
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--success) 12%, transparent)',
                            color: 'var(--success)',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '11px',
                          }}
                        >
                          {acc.type === 'header' ? 'include/' : 'src/'}
                          {acc.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Destination Mode Selector */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '6px' }}>
                      Destination Project Mode
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                      {/* Option 1: Current Project */}
                      <div
                        onClick={() => {
                          if (projectPath) setAsNewProject(false);
                        }}
                        style={{
                          minWidth: 0,
                          opacity: projectPath ? 1 : 0.55,
                          border: !asNewProject ? '2px solid var(--accent-primary)' : '1px solid var(--border-primary)',
                          backgroundColor: !asNewProject ? 'rgba(33, 150, 243, 0.08)' : 'var(--bg-main)',
                          borderRadius: 'var(--radius-small)',
                          padding: '10px 12px',
                          cursor: projectPath ? 'pointer' : 'not-allowed',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-primary)' }}>
                          <FolderInput size={15} color={!asNewProject ? 'var(--accent-primary)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
                          <span>Convert into Current Project</span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.4', wordBreak: 'break-word' }}>
                          {projectPath
                            ? `Transpiles into active workspace (${currentProjectName || 'Current'}) and auto-adds all libraries into current project.`
                            : 'Open or create a project first to convert into an existing workspace.'}
                        </div>
                      </div>

                      {/* Option 2: New Project */}
                      <div
                        onClick={() => setAsNewProject(true)}
                        style={{
                          minWidth: 0,
                          border: asNewProject ? '2px solid var(--accent-primary)' : '1px solid var(--border-primary)',
                          backgroundColor: asNewProject ? 'rgba(33, 150, 243, 0.08)' : 'var(--bg-main)',
                          borderRadius: 'var(--radius-small)',
                          padding: '10px 12px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '12px', color: 'var(--text-primary)' }}>
                          <FolderPlus size={15} color={asNewProject ? 'var(--accent-primary)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
                          <span>Create New Standalone Project</span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                          Creates a brand new, isolated project folder with dedicated platformio.ini and lib/ folders.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Target Board Selector */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
                    <div style={{ minWidth: 0 }}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                        Target Microcontroller Board
                      </label>
                      <select
                        value={targetEnv}
                        onChange={(e) => setTargetEnv(e.target.value)}
                        style={{
                          width: '100%',
                          minWidth: 0,
                          height: '34px',
                          padding: '4px 10px',
                          backgroundColor: 'var(--bg-main)',
                          border: '1px solid var(--border-primary)',
                          borderRadius: 'var(--radius-small)',
                          color: 'var(--text-primary)',
                          fontSize: '12px',
                        }}
                      >
                        {analysis.boardProfiles &&
                          Object.entries(analysis.boardProfiles).map(([key, prof]: any) => (
                            <option key={key} value={key}>
                              {prof.name} {key === analysis.detectedBoard ? '★ (Auto-detected)' : ''}
                            </option>
                          ))}
                      </select>
                    </div>

                    {asNewProject && (
                      <div style={{ minWidth: 0 }}>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          New Project Name
                        </label>
                        <input
                          type="text"
                          value={projectName}
                          onChange={(e) => setProjectName(e.target.value)}
                          style={{
                            width: '100%',
                            minWidth: 0,
                            height: '34px',
                            padding: '4px 12px',
                            backgroundColor: 'var(--bg-main)',
                            border: '1px solid var(--border-primary)',
                            borderRadius: 'var(--radius-small)',
                            color: 'var(--text-primary)',
                            fontSize: '12px',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Detected Libraries Section (Beginner Friendly) */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        <Library size={15} color="var(--accent-bright)" style={{ flexShrink: 0 }} />
                        <span>Detected Libraries &amp; Dependencies</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          ({analysis.detectedLibraries?.length || 0} found)
                        </span>
                      </div>
                      <span style={{ fontSize: '11px', color: 'var(--accent-bright)', fontWeight: 500 }}>
                        Auto-Setup Enabled
                      </span>
                    </div>

                    <div
                      style={{
                        backgroundColor: 'var(--bg-main)',
                        border: '1px solid var(--border-primary)',
                        borderRadius: 'var(--radius-small)',
                        maxHeight: '190px',
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      {analysis.detectedLibraries?.length === 0 ? (
                        <div style={{ padding: '14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                          No external libraries required. Standalone sketch ready!
                        </div>
                      ) : (
                        analysis.detectedLibraries.map((lib: any) => {
                          const isInstallable =
                            lib.category === 'registry' ||
                            lib.category === 'managed_library' ||
                            lib.category === 'unknown';
                          const isChecked = selectedLibHeaders[lib.header] !== false;

                          let badgeColor = 'var(--text-muted)';
                          let badgeBg = 'var(--bg-hover)';
                          if (lib.category === 'registry' || lib.category === 'unknown') {
                            badgeColor = 'var(--accent-bright)';
                            badgeBg = 'color-mix(in srgb, var(--accent-bright) 14%, transparent)';
                          } else if (lib.category === 'managed_library') {
                            badgeColor = 'var(--info)';
                            badgeBg = 'color-mix(in srgb, var(--info) 14%, transparent)';
                          } else if (lib.category === 'builtin') {
                            badgeColor = 'var(--success)';
                            badgeBg = 'color-mix(in srgb, var(--success) 14%, transparent)';
                          } else if (lib.category === 'local_header') {
                            badgeColor = 'var(--warning)';
                            badgeBg = 'color-mix(in srgb, var(--warning) 14%, transparent)';
                          }

                          return (
                            <div
                              key={lib.header}
                              style={{
                                padding: '8px 12px',
                                borderBottom: '1px solid var(--border-secondary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                fontSize: '12px',
                                flexShrink: 0,
                                backgroundColor: isInstallable && isChecked ? 'rgba(0, 191, 165, 0.03)' : 'transparent',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0, flex: 1 }}>
                                {isInstallable ? (
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    onChange={() => toggleLibrarySelection(lib.header)}
                                    style={{ cursor: 'pointer', marginTop: '3px' }}
                                  />
                                ) : (
                                  <Check size={14} color="var(--success)" style={{ flexShrink: 0, marginTop: '2px' }} />
                                )}
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px' }}>
                                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                                      {lib.name}
                                    </span>
                                    <code style={{ fontSize: '11px', color: 'var(--text-muted)', wordBreak: 'break-all' }}>
                                      &lt;{lib.header}&gt;
                                    </code>
                                  </div>
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', lineHeight: 1.35, marginTop: '2px', wordBreak: 'break-word' }}>
                                    {lib.description}
                                  </div>
                                </div>
                              </div>

                              <span
                                style={{
                                  fontSize: '10px',
                                  padding: '2px 8px',
                                  borderRadius: '10px',
                                  backgroundColor: badgeBg,
                                  color: badgeColor,
                                  fontWeight: 500,
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0,
                                }}
                              >
                                {lib.categoryLabel || lib.category}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Automated Options Checklist */}
                  <div
                    style={{
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-primary)',
                      borderRadius: 'var(--radius-small)',
                      padding: '10px 12px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                      gap: '10px 14px',
                      fontSize: '11.5px',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minWidth: 0, lineHeight: 1.35 }}>
                      <input
                        type="checkbox"
                        checked={autoAddLibraries}
                        onChange={(e) => setAutoAddLibraries(e.target.checked)}
                      />
                      <span>Auto-add packages to platformio.ini</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minWidth: 0, lineHeight: 1.35 }}>
                      <input
                        type="checkbox"
                        checked={autoCopyArduinoLibs}
                        onChange={(e) => setAutoCopyArduinoLibs(e.target.checked)}
                      />
                      <span>Auto-copy Turbo IDE libraries to lib/</span>
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minWidth: 0, lineHeight: 1.35 }}>
                      <input
                        type="checkbox"
                        checked={importAccompanyingFiles}
                        onChange={(e) => setImportAccompanyingFiles(e.target.checked)}
                      />
                      <span>Import .h headers and .cpp files</span>
                    </label>

                    {!asNewProject && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minWidth: 0, lineHeight: 1.35 }}>
                        <input
                          type="checkbox"
                          checked={isolateSketch}
                          onChange={(e) => setIsolateSketch(e.target.checked)}
                        />
                        <span>Backup current firmware before converting</span>
                      </label>
                    )}
                  </div>
                </>
              )}
            </>
          )}
          </div>
        </div>

        {/* Footer Actions */}
        {!result && (
          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid var(--border-primary)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              flexShrink: 0,
              backgroundColor: 'var(--bg-panel)',
            }}
          >
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Sparkles size={13} color="var(--accent-bright)" />
              <span>Beginner friendly: Automatically generates forward prototypes and resolves libraries</span>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <Button variant="secondary" onClick={() => setInoConverterModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!sketchPath || converting || analyzing}
                onClick={handleConvert}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {converting ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    Converting & Configuring...
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    Convert & Add Libraries
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
