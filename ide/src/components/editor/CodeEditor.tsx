import React, { useEffect, useRef } from 'react';
import MonacoEditor, { OnMount } from '@monaco-editor/react';
import './monacoSetup';
import { useEditorStore } from '../../stores/editorStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useDebugStore } from '../../stores/debugStore';
import { normalizeDebugPath } from '../../services/firmwareDebugEngine';
import { doesProblemMatchFile } from '../../utils/buildFailureExplainer';
import {
  ArrowDown,
  ArrowUp,
  Activity,
  Blocks,
  Bug,
  CircuitBoard,
  Command,
  Cpu,
  FileCode2,
  FilePlus2,
  FolderOpen,
  GitBranch,
  Library,
  Pause,
  Play,
  Radio,
  Rocket,
  RotateCcw,
  Search,
  Square,
  StepForward,
  Terminal,
  Upload,
  Wrench,
} from 'lucide-react';
import { notificationService } from '../../services/notificationService';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { usePanelStore } from '../../stores/panelStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useGitStore } from '../../stores/gitStore';
import { TurboIdeLogo } from '../common/BrandLogo';

const getMonacoTheme = (theme: string) =>
  theme === 'light' || theme === 'solarized'
    ? 'light'
    : theme === 'darcula'
      ? 'darcula'
      : theme === 'dark'
        ? 'turbo-dark'
        : 'vs-dark';

export const CodeEditor: React.FC = () => {
  const { openFiles, activeFilePath, problems, updateFileContent, setCursorPosition } = useEditorStore();
  const { theme, editorFontSize, editorLineHeight, minimap, lineNumbers, wordWrap, tabSize } = useSettingsStore();
  const {
    breakpoints,
    activeLocation,
    status: debugStatus,
    continueExecution,
    pauseExecution,
    stepOver,
    stepInto,
    stepOut,
    restartDebugging,
    stopDebugging,
  } = useDebugStore();

  const activeFile = openFiles.find((f) => f.path === activeFilePath);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationIdsRef = useRef<string[]>([]);
  const problemDecorationIdsRef = useRef<string[]>([]);
  const pendingRevealRef = useRef<{ line: number; column?: number } | null>(null);
  const activeFilePathRef = useRef<string | null>(activeFilePath);
  activeFilePathRef.current = activeFilePath;

  const {
    setNewProjectModalOpen,
    setInoConverterModalOpen,
    setCommandPaletteOpen,
    setActiveView,
    setSidebarVisible,
    setBottomPanelVisible,
  } = useAppStore();
  const { openProjectFolder, projectPath, boardConfig, buildProgress, startBuild, startUpload } = useProjectStore();
  const { createNewFileTab } = useEditorStore();
  const { setActiveTab } = usePanelStore();
  const connection = useDeviceStore((state) => state.connection);
  const branch = useGitStore((state) => state.branch);

  const syncProblemMarkersAndHighlights = (
    editorInstance: any,
    monacoInstance: any,
    targetFilePath: string | null,
    problemList: typeof problems,
    workspaceRoot: string
  ) => {
    if (!editorInstance || !monacoInstance) return;
    const model = editorInstance.getModel();
    if (!model) return;

    if (!targetFilePath) {
      monacoInstance.editor.setModelMarkers(model, 'turbo-compiler', []);
      problemDecorationIdsRef.current = editorInstance.deltaDecorations(problemDecorationIdsRef.current, []);
      return;
    }

    const lineCount = model.getLineCount();
    const matchingProblems = problemList.filter((p) =>
      doesProblemMatchFile(p.file, targetFilePath, workspaceRoot)
    );

    const markers = matchingProblems.map((prob) => {
      const clampedLine = Math.min(Math.max(1, prob.line || 1), lineCount);
      const maxCol = model.getLineMaxColumn(clampedLine);
      const startCol = Math.min(Math.max(1, prob.column || 1), maxCol);
      const endCol = startCol < maxCol ? maxCol : Math.min(maxCol, startCol + 1);
      return {
        severity:
          prob.severity === 'error'
            ? monacoInstance.MarkerSeverity.Error
            : prob.severity === 'warning'
              ? monacoInstance.MarkerSeverity.Warning
              : monacoInstance.MarkerSeverity.Info,
        message: prob.message,
        source: prob.source || 'Compiler',
        startLineNumber: clampedLine,
        startColumn: startCol,
        endLineNumber: clampedLine,
        endColumn: endCol,
      };
    });

    monacoInstance.editor.setModelMarkers(model, 'turbo-compiler', markers);

    const decorations = matchingProblems.map((prob) => {
      const clampedLine = Math.min(Math.max(1, prob.line || 1), lineCount);
      const isError = prob.severity === 'error';
      const label = isError ? 'Error' : prob.severity === 'warning' ? 'Warning' : 'Info';
      return {
        range: new monacoInstance.Range(clampedLine, 1, clampedLine, 1),
        options: {
          isWholeLine: true,
          className: isError ? 'compiler-error-line' : 'compiler-warning-line',
          glyphMarginClassName: isError ? 'compiler-error-glyph' : 'compiler-warning-glyph',
          glyphMarginHoverMessage: { value: `**Compiler ${label}** (Line ${clampedLine}): ${prob.message}` },
          hoverMessage: { value: `**Compiler ${label}:** ${prob.message}` },
          overviewRuler: {
            color: isError ? '#f14c4c' : '#cca700',
            position: monacoInstance.editor.OverviewRulerLane.Full,
          },
        },
      };
    });

    problemDecorationIdsRef.current = editorInstance.deltaDecorations(
      problemDecorationIdsRef.current,
      decorations
    );
  };

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    monaco.editor.defineTheme('turbo-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
        { token: 'keyword', foreground: '569cd6' },
        { token: 'keyword.control', foreground: 'c586c0' },
        { token: 'keyword.directive', foreground: 'c586c0' },
        { token: 'type', foreground: '4ec9b0' },
        { token: 'type.identifier', foreground: '4ec9b0' },
        { token: 'identifier', foreground: 'd4d4d4' },
        { token: 'string', foreground: 'ce9178' },
        { token: 'string.escape', foreground: 'd7ba7d' },
        { token: 'number', foreground: 'b5cea8' },
        { token: 'delimiter', foreground: 'd4d4d4' },
        { token: 'annotation', foreground: 'dcdcaa' },
        { token: 'tag', foreground: '569cd6' },
        { token: 'attribute.name', foreground: '9cdcfe' },
        { token: 'attribute.value', foreground: 'ce9178' },
      ],
      colors: {
        'editor.background': '#030305',
        'editor.foreground': '#d4d4d4',
        'editorLineNumber.foreground': '#4a4a58',
        'editorLineNumber.activeForeground': '#a78bfa',
        'editor.selectionBackground': '#7c3aed40',
        'editor.inactiveSelectionBackground': '#7c3aed20',
        'editor.lineHighlightBackground': '#10101899',
        'editorCursor.foreground': '#a78bfa',
        'editorWhitespace.foreground': '#181822',
        'editorIndentGuide.background1': '#12121a',
        'editorIndentGuide.activeBackground1': '#2a2a38',
        'editorGutter.background': '#030305',
        'editorWidget.background': '#020203',
        'editorWidget.border': '#171720',
        'editorSuggestWidget.background': '#020203',
        'editorSuggestWidget.selectedBackground': '#191229',
        'editorSuggestWidget.highlightForeground': '#a78bfa',
      },
    });

    monaco.editor.defineTheme('darcula', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '707070', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'CC8242' },
        { token: 'type', foreground: '7A9EC2' },
        { token: 'identifier', foreground: 'CCCCCC' },
        { token: 'string', foreground: '6A8759' },
        { token: 'number', foreground: '7A9EC2' },
        { token: 'delimiter', foreground: 'CCCCCC' },
        { token: 'tag', foreground: 'FFC66D' },
        { token: 'attribute.name', foreground: 'CCCCCC' },
        { token: 'attribute.value', foreground: '6A8759' },
      ],
      colors: {
        'editor.background': '#242424',
        'editor.foreground': '#CCCCCC',
        'editorLineNumber.foreground': '#606366',
        'editorLineNumber.activeForeground': '#CCCCCC',
        'editor.selectionBackground': '#204182CC',
        'editor.inactiveSelectionBackground': '#20418266',
        'editor.lineHighlightBackground': '#FFFFFF0B',
        'editorCursor.foreground': '#BBBBBB',
        'editorWhitespace.foreground': '#3B3B3B',
        'editorIndentGuide.background1': '#3B3B3B',
        'editorIndentGuide.activeBackground1': '#707070',
        'editorGutter.background': '#242424',
        'editorWidget.background': '#303030',
        'editorWidget.border': '#3C3F41',
        'editorSuggestWidget.background': '#303030',
        'editorSuggestWidget.selectedBackground': '#204182',
        'editorSuggestWidget.highlightForeground': '#CC8242',
      },
    });
    monaco.editor.setTheme(getMonacoTheme(theme));

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });

    editor.onMouseDown((e) => {
      const targetType = e.target?.type;
      const line = e.target?.position?.lineNumber;
      const currentPath = activeFilePathRef.current;
      if (!line || !currentPath) return;

      if (
        targetType === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN ||
        targetType === monaco.editor.MouseTargetType.GUTTER_LINE_DECORATIONS
      ) {
        useDebugStore.getState().toggleBreakpoint(currentPath, line);
      }
    });

    const storeState = useEditorStore.getState();
    syncProblemMarkersAndHighlights(
      editor,
      monaco,
      storeState.activeFilePath,
      storeState.problems,
      useProjectStore.getState().projectPath
    );

    if (pendingRevealRef.current) {
      const { line, column } = pendingRevealRef.current;
      pendingRevealRef.current = null;
      const lineCount = editor.getModel()?.getLineCount() || line;
      const safeLine = Math.min(Math.max(1, line), lineCount);
      editor.revealLineInCenter(safeLine);
      editor.setPosition({ lineNumber: safeLine, column: Math.max(1, column || 1) });
      editor.focus();
    }
  };

  useEffect(() => {
    if (!monacoRef.current) return;
    monacoRef.current.editor.setTheme(getMonacoTheme(theme));
  }, [theme]);

  useEffect(() => {
    const onRevealLine = (event: Event) => {
      const detail = (event as CustomEvent<{ line?: number; column?: number }>).detail;
      const line = detail?.line;
      const column = detail?.column || 1;
      if (!line) return;
      if (!editorRef.current) {
        pendingRevealRef.current = { line, column };
        return;
      }
      const lineCount = editorRef.current.getModel()?.getLineCount() || line;
      const safeLine = Math.min(Math.max(1, line), lineCount);
      editorRef.current.revealLineInCenter(safeLine);
      editorRef.current.setPosition({ lineNumber: safeLine, column: Math.max(1, column) });
      editorRef.current.focus();
    };
    const onEditorAction = (event: Event) => {
      const action = (event as CustomEvent<{ action?: string }>).detail?.action;
      const editor = editorRef.current;
      if (!action || !editor) return;
      editor.focus();
      switch (action) {
        case 'undo':
          editor.trigger('menu', 'undo', null);
          break;
        case 'redo':
          editor.trigger('menu', 'redo', null);
          break;
        case 'find':
          editor.getAction('actions.find')?.run();
          break;
        case 'replace':
          editor.getAction('editor.action.startFindReplaceAction')?.run();
          break;
        case 'cut':
          document.execCommand('cut');
          break;
        case 'copy':
          document.execCommand('copy');
          break;
        case 'paste':
          navigator.clipboard?.readText().then((text) => {
            if (!text) return;
            const selection = editor.getSelection();
            if (selection) {
              editor.executeEdits('menu-paste', [{ range: selection, text, forceMoveMarkers: true }]);
            }
          }).catch(() => {});
          break;
      }
    };
    window.addEventListener('editor:reveal-line', onRevealLine);
    window.addEventListener('editor:action', onEditorAction);
    return () => {
      window.removeEventListener('editor:reveal-line', onRevealLine);
      window.removeEventListener('editor:action', onEditorAction);
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !activeFilePath) return;

    const normActive = normalizeDebugPath(activeFilePath);
    const fileBreakpoints = breakpoints.filter((b) => normalizeDebugPath(b.file) === normActive);

    const newDecorations: any[] = fileBreakpoints.map((bp) => {
      const glyphClass = !bp.enabled
        ? 'debug-breakpoint-disabled-glyph'
        : bp.logMessage
          ? 'debug-breakpoint-logpoint-glyph'
          : bp.condition || bp.hitCondition
            ? 'debug-breakpoint-conditional-glyph'
            : 'debug-breakpoint-glyph';

      const hoverMessage = !bp.enabled
        ? 'Breakpoint (disabled)'
        : bp.logMessage
          ? `Logpoint: ${bp.logMessage}`
          : bp.condition
            ? `Conditional Breakpoint: ${bp.condition}`
            : `Breakpoint (line ${bp.line}, hits: ${bp.hitCount})`;

      return {
        range: new monaco.Range(bp.line, 1, bp.line, 1),
        options: {
          isWholeLine: false,
          glyphMarginClassName: glyphClass,
          glyphMarginHoverMessage: { value: hoverMessage },
        },
      };
    });

    if (
      debugStatus === 'paused' &&
      activeLocation &&
      normalizeDebugPath(activeLocation.file) === normActive
    ) {
      newDecorations.push({
        range: new monaco.Range(activeLocation.line, 1, activeLocation.line, 1),
        options: {
          isWholeLine: true,
          className: 'debug-active-line',
          glyphMarginClassName: 'debug-active-glyph',
          glyphMarginHoverMessage: { value: 'Current execution line' },
        },
      });
    }

    decorationIdsRef.current = editor.deltaDecorations(decorationIdsRef.current, newDecorations);
  }, [breakpoints, activeLocation, debugStatus, activeFilePath, activeFile?.content]);

  useEffect(() => {
    syncProblemMarkersAndHighlights(editorRef.current, monacoRef.current, activeFilePath, problems, projectPath);
  }, [problems, activeFilePath, activeFile?.content, projectPath]);

  if (!activeFile) {
    const errorCount = problems.filter((p) => p.severity === 'error').length;

    return (
      <div className="welcome-screen">
        <div className="welcome-hero">
          <div className="welcome-mark">
            <TurboIdeLogo size={52} />
          </div>
          <div className="welcome-kicker">TURBO IDE · HARDWARE COMMAND DECK</div>
          <h2 className="welcome-title">Build. Flash. Observe.</h2>
          <p className="welcome-subtitle">
            Every embedded workflow—code, compile, flash, serial telemetry, and RTOS inspection—organized in one click.
          </p>

          <div className="welcome-actions">
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(true)}
              className="welcome-primary-action"
            >
              <Rocket size={15} />
              New Project
            </button>
            <button
              type="button"
              onClick={openProjectFolder}
              className="welcome-secondary-action"
            >
              <FolderOpen size={15} />
              Open Folder
            </button>
            <button
              type="button"
              onClick={() => setInoConverterModalOpen(true)}
              className="welcome-secondary-action"
            >
              <FileCode2 size={15} />
              Import .ino
            </button>
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="welcome-secondary-action"
            >
              <Command size={15} />
              Commands
            </button>
          </div>

          <div className="welcome-cli-strip" aria-label="Turbo CLI Quick Commands">
            <Terminal size={12.5} style={{ color: 'var(--accent-bright)', flexShrink: 0 }} />
            <span className="welcome-cli-label">CLI:</span>
            {['turbo .', 'turbo build', 'turbo ports', 'turbo upload'].map((cmd) => (
              <button
                key={cmd}
                type="button"
                className="welcome-cli-chip"
                title={`Copy "${cmd}" & open Terminal`}
                onClick={() => {
                  navigator.clipboard?.writeText(cmd).catch(() => {});
                  setActiveTab('terminal');
                  setBottomPanelVisible(true);
                  notificationService.info(`Copied "${cmd}" — paste or run inside Terminal`);
                }}
              >
                <code>{cmd}</code>
              </button>
            ))}
          </div>
        </div>

        {/* Live Hardware Telemetry Strip */}
        <div className="welcome-telemetry-row">
          <button
            type="button"
            className="welcome-stat-tile"
            onClick={() => {
              setActiveView('boards');
              setSidebarVisible(true);
            }}
          >
            <span className="welcome-stat-label">TARGET MCU</span>
            <strong className="welcome-stat-value">{boardConfig.board}</strong>
            <span className="welcome-stat-sub">env: {boardConfig.environment}</span>
          </button>

          <button
            type="button"
            className="welcome-stat-tile"
            onClick={() => {
              setActiveTab('serial');
              setBottomPanelVisible(true);
            }}
          >
            <span className="welcome-stat-label">SERIAL LINK</span>
            <strong className="welcome-stat-value">
              <span className={`welcome-live-dot ${connection.isConnected ? 'is-live' : ''}`} />
              {connection.port || 'No Port'}
            </strong>
            <span className="welcome-stat-sub">
              {connection.isConnected ? `${connection.baudRate} bps active` : 'Click to connect'}
            </span>
          </button>

          <button
            type="button"
            className="welcome-stat-tile"
            onClick={() => {
              setActiveTab(errorCount > 0 ? 'problems' : 'build');
              setBottomPanelVisible(true);
            }}
          >
            <span className="welcome-stat-label">DIAGNOSTICS</span>
            <strong className="welcome-stat-value">
              {errorCount > 0 ? `${errorCount} Build Error${errorCount > 1 ? 's' : ''}` : buildProgress.status.toUpperCase()}
            </strong>
            <span className="welcome-stat-sub">branch: {branch}</span>
          </button>
        </div>

        {/* 3-Pillar Structured Feature Hub */}
        <div className="welcome-pillars">
          <div className="welcome-pillar-card">
            <div className="welcome-pillar-head">
              <span className="welcome-pillar-dot is-mint" />
              <span>01 · Code &amp; Workspace</span>
            </div>
            <div className="welcome-pillar-actions">
              <button type="button" className="welcome-action-row" onClick={() => void createNewFileTab()}>
                <FilePlus2 size={14} />
                <span>New C++ Source File</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('search');
                  setSidebarVisible(true);
                }}
              >
                <Search size={14} />
                <span>Search Across Project</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('git');
                  setSidebarVisible(true);
                }}
              >
                <GitBranch size={14} />
                <span>Source Control &amp; Git</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('extensions');
                  setSidebarVisible(true);
                }}
              >
                <Blocks size={14} />
                <span>Extensions &amp; Addons</span>
              </button>
            </div>
          </div>

          <div className="welcome-pillar-card">
            <div className="welcome-pillar-head">
              <span className="welcome-pillar-dot is-amber" />
              <span>02 · Build &amp; Flash</span>
            </div>
            <div className="welcome-pillar-actions">
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveTab('build');
                  setBottomPanelVisible(true);
                  void startBuild();
                }}
              >
                <Wrench size={14} />
                <span>Verify / Compile Firmware</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveTab('build');
                  setBottomPanelVisible(true);
                  void startUpload();
                }}
              >
                <Upload size={14} />
                <span>Flash Firmware to Board</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('boards');
                  setSidebarVisible(true);
                }}
              >
                <CircuitBoard size={14} />
                <span>Board &amp; Port Manager</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('debug');
                  setSidebarVisible(true);
                }}
              >
                <Bug size={14} />
                <span>Hardware GDB Debugger</span>
              </button>
            </div>
          </div>

          <div className="welcome-pillar-card">
            <div className="welcome-pillar-head">
              <span className="welcome-pillar-dot is-violet" />
              <span>03 · Live Lab &amp; OS</span>
            </div>
            <div className="welcome-pillar-actions">
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveTab('serial');
                  setBottomPanelVisible(true);
                }}
              >
                <Radio size={14} />
                <span>Serial Monitor Console</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveTab('plotter');
                  setBottomPanelVisible(true);
                }}
              >
                <Activity size={14} />
                <span>Real-Time Serial Plotter</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('libraries');
                  setSidebarVisible(true);
                }}
              >
                <Library size={14} />
                <span>Library Package Manager</span>
              </button>
              <button
                type="button"
                className="welcome-action-row"
                onClick={() => {
                  setActiveView('rtos');
                  setSidebarVisible(true);
                }}
              >
                <Cpu size={14} />
                <span>FreeRTOS Dual-Core Studio</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isDebugActive =
    debugStatus === 'paused' || debugStatus === 'running' || debugStatus === 'starting';

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {isDebugActive && (
        <div
          role="toolbar"
          aria-label="Debug Session Controls"
          style={{
            position: 'absolute',
            top: '8px',
            right: '24px',
            zIndex: 30,
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            borderRadius: '6px',
            backgroundColor: 'var(--bg-sidebar)',
            border: '1px solid var(--border-primary)',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: debugStatus === 'paused' ? '#facc15' : '#22c55e',
              marginRight: '4px',
            }}
          />
          {debugStatus === 'paused' ? (
            <button
              type="button"
              title="Continue (F5)"
              onClick={continueExecution}
              className="sidebar-icon-action"
              style={{ color: '#22c55e' }}
            >
              <Play size={14} />
            </button>
          ) : (
            <button
              type="button"
              title="Pause (F6)"
              onClick={pauseExecution}
              className="sidebar-icon-action"
              style={{ color: '#facc15' }}
            >
              <Pause size={14} />
            </button>
          )}
          <button
            type="button"
            title="Step Over (F10)"
            onClick={stepOver}
            disabled={debugStatus !== 'paused'}
            className="sidebar-icon-action"
            style={{ opacity: debugStatus === 'paused' ? 1 : 0.4 }}
          >
            <StepForward size={14} />
          </button>
          <button
            type="button"
            title="Step Into (F11)"
            onClick={stepInto}
            disabled={debugStatus !== 'paused'}
            className="sidebar-icon-action"
            style={{ opacity: debugStatus === 'paused' ? 1 : 0.4 }}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            title="Step Out (Shift+F11)"
            onClick={stepOut}
            disabled={debugStatus !== 'paused'}
            className="sidebar-icon-action"
            style={{ opacity: debugStatus === 'paused' ? 1 : 0.4 }}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            title="Restart Debugging (Ctrl+Shift+F5)"
            onClick={() => void restartDebugging()}
            className="sidebar-icon-action"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            title="Stop Debugging (Shift+F5)"
            onClick={() => void stopDebugging()}
            className="sidebar-icon-action"
            style={{ color: 'var(--error)' }}
          >
            <Square size={13} />
          </button>
        </div>
      )}

      <MonacoEditor
        height="100%"
        path={activeFile.path}
        language={activeFile.language || 'cpp'}
        value={activeFile.content}
        theme={getMonacoTheme(theme)}
        loading={
          <div style={{ padding: '16px', color: 'var(--text-muted)', fontSize: '12px' }}>
            Initializing editor...
          </div>
        }
        onMount={handleEditorDidMount}
        onChange={(val) => {
          if (val !== undefined && activeFile) {
            updateFileContent(activeFile.path, val);
          }
        }}
        options={{
          fontSize: editorFontSize,
          lineHeight: editorLineHeight,
          letterSpacing: 0.25,
          fontFamily: "'Cascadia Code', 'Cascadia Mono', Consolas, 'Courier New', monospace",
          fontLigatures: true,
          minimap: { enabled: minimap },
          lineNumbers: lineNumbers ? 'on' : 'off',
          glyphMargin: true,
          wordWrap: wordWrap ? 'on' : 'off',
          tabSize: tabSize,
          automaticLayout: true,
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          renderLineHighlight: 'all',
          bracketPairColorization: { enabled: true },
          padding: { top: 8, bottom: 8 },
        }}
      />
    </div>
  );
};
