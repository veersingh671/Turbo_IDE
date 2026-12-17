import React, { useEffect, useRef } from 'react';
import MonacoEditor, { OnMount } from '@monaco-editor/react';
import './monacoSetup';
import { useEditorStore } from '../../stores/editorStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useDebugStore } from '../../stores/debugStore';
import { normalizeDebugPath } from '../../services/firmwareDebugEngine';
import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Square,
  StepForward,
  TerminalSquare,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { TurboIdeLogo } from '../common/BrandLogo';

const getMonacoTheme = (theme: string) =>
  theme === 'light' || theme === 'solarized' ? 'light' : theme === 'darcula' ? 'darcula' : 'vs-dark';

export const CodeEditor: React.FC = () => {
  const { openFiles, activeFilePath, updateFileContent, setCursorPosition } = useEditorStore();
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
  const activeFilePathRef = useRef<string | null>(activeFilePath);
  activeFilePathRef.current = activeFilePath;

  const { setNewProjectModalOpen } = useAppStore();
  const { openProjectFolder } = useProjectStore();

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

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
  };

  useEffect(() => {
    if (!monacoRef.current) return;
    monacoRef.current.editor.setTheme(getMonacoTheme(theme));
  }, [theme]);

  useEffect(() => {
    const onRevealLine = (event: Event) => {
      const detail = (event as CustomEvent<{ line?: number }>).detail;
      const line = detail?.line;
      if (!line || !editorRef.current) return;
      editorRef.current.revealLineInCenter(line);
      editorRef.current.setPosition({ lineNumber: line, column: 1 });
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

  if (!activeFile) {
    return (
      <div
        className="welcome-screen"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          backgroundColor: 'var(--bg-main)',
          color: 'var(--text-muted)',
          gap: '22px',
        }}
      >
        <div
          className="welcome-mark"
          style={{
            width: '86px',
            height: '86px',
            borderRadius: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-primary)',
          }}
        >
          <TurboIdeLogo size={56} />
        </div>
        <div className="welcome-copy" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '26px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px', letterSpacing: '-0.02em' }}>
            Build something real.
          </div>
          <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
            Your embedded workspace is ready when you are.
          </div>
        </div>
        <div className="welcome-actions" style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => setNewProjectModalOpen(true)}
            className="welcome-primary-action"
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              background: 'var(--accent-primary)',
              color: '#fff',
              fontSize: '13.5px',
              fontWeight: 600,
            }}
          >
            <Rocket size={16} />
            New Project
          </button>
          <button
            onClick={openProjectFolder}
            className="welcome-secondary-action"
            style={{
              padding: '9px 18px',
              borderRadius: '8px',
              background: 'var(--bg-hover)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-primary)',
              fontSize: '13.5px',
              fontWeight: 600,
            }}
          >
            <FolderOpen size={16} />
            Open Folder
          </button>
        </div>
        <div className="welcome-shortcuts">
          <span>
            <Wrench size={14} /> Verify &amp; upload firmware
          </span>
          <span>
            <TerminalSquare size={14} /> Monitor serial output
          </span>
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
          fontFamily: "'Cascadia Code', 'Cascadia Mono', Consolas, 'Courier New', monospace",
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
