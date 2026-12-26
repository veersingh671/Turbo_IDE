import React, { useEffect, useRef } from 'react';
import MonacoEditor, { OnMount } from '@monaco-editor/react';
import { preloadLanguageWorker, registerTurboMonacoThemes } from './monacoSetup';
import { useEditorStore } from '../../stores/editorStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { useDebugStore } from '../../stores/debugStore';
import { normalizeDebugPath } from '../../services/firmwareDebugEngine';
import { doesProblemMatchFile } from '../../utils/buildFailureExplainer';
import {
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Square,
  StepForward,
} from 'lucide-react';
import { useProjectStore } from '../../stores/projectStore';
import { getThemeDefinition } from '../../themes/themeRegistry';
import { getCodeFontDefinition } from '../../themes/fontRegistry';
import { readClipboardText } from '../../utils/clipboard';

const getMonacoTheme = (theme: string) => `turbo-theme-${getThemeDefinition(theme).id}`;

function formatCppIndentation(source: string, indentUnit: string): string {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  let depth = 0;
  let inBlockComment = false;
  const formatted: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      formatted.push('');
      continue;
    }

    const startsClosing = trimmed.startsWith('}') || trimmed.startsWith('case ') || trimmed.startsWith('default:');
    const lineDepth = startsClosing && trimmed.startsWith('}') ? Math.max(0, depth - 1) : depth;
    const caseOffset = trimmed.startsWith('case ') || trimmed.startsWith('default:') ? Math.max(0, lineDepth - 1) : lineDepth;

    if (inBlockComment) {
      formatted.push(`${indentUnit.repeat(lineDepth)} ${trimmed}`.replace(/^\s+$/, ''));
    } else if (trimmed.startsWith('#')) {
      formatted.push(trimmed);
    } else {
      formatted.push(`${indentUnit.repeat(caseOffset)}${trimmed}`);
    }

    let inString: '"' | "'" | null = null;
    for (let i = 0; i < trimmed.length; i++) {
      const ch = trimmed[i];
      const next = trimmed[i + 1];
      if (inBlockComment) {
        if (ch === '*' && next === '/') {
          inBlockComment = false;
          i++;
        }
        continue;
      }
      if (inString) {
        if (ch === '\\') {
          i++;
        } else if (ch === inString) {
          inString = null;
        }
        continue;
      }
      if (ch === '/' && next === '/') break;
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inString = ch;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth = Math.max(0, depth - 1);
    }
  }

  return formatted.join(eol);
}

export const CodeEditor: React.FC = () => {
  const openFiles = useEditorStore((s) => s.openFiles);
  const activeFilePath = useEditorStore((s) => s.activeFilePath);
  const problems = useEditorStore((s) => s.problems);
  const updateFileContent = useEditorStore((s) => s.updateFileContent);
  const setCursorPosition = useEditorStore((s) => s.setCursorPosition);

  const theme = useSettingsStore((s) => s.theme);
  const codeFontFamily = useSettingsStore((s) => s.codeFontFamily);
  const editorFontSize = useSettingsStore((s) => s.editorFontSize);
  const editorLineHeight = useSettingsStore((s) => s.editorLineHeight);
  const minimap = useSettingsStore((s) => s.minimap);
  const lineNumbers = useSettingsStore((s) => s.lineNumbers);
  const wordWrap = useSettingsStore((s) => s.wordWrap);
  const tabSize = useSettingsStore((s) => s.tabSize);
  const insertSpaces = useSettingsStore((s) => s.insertSpaces);
  const renderWhitespace = useSettingsStore((s) => s.renderWhitespace);
  const stickyScroll = useSettingsStore((s) => s.stickyScroll);
  const bracketGuides = useSettingsStore((s) => s.bracketGuides);

  const breakpoints = useDebugStore((s) => s.breakpoints);
  const activeLocation = useDebugStore((s) => s.activeLocation);
  const debugStatus = useDebugStore((s) => s.status);
  const continueExecution = useDebugStore((s) => s.continueExecution);
  const pauseExecution = useDebugStore((s) => s.pauseExecution);
  const stepOver = useDebugStore((s) => s.stepOver);
  const stepInto = useDebugStore((s) => s.stepInto);
  const stepOut = useDebugStore((s) => s.stepOut);
  const restartDebugging = useDebugStore((s) => s.restartDebugging);
  const stopDebugging = useDebugStore((s) => s.stopDebugging);

  const projectPath = useProjectStore((s) => s.projectPath);

  const activeFile = openFiles.find((f) => f.path === activeFilePath);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const decorationIdsRef = useRef<string[]>([]);
  const problemDecorationIdsRef = useRef<string[]>([]);
  const hadProblemMarkersRef = useRef<boolean>(false);
  const pendingRevealRef = useRef<{ line: number; column?: number } | null>(null);
  const activeFilePathRef = useRef<string | null>(activeFilePath);
  activeFilePathRef.current = activeFilePath;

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

    if (!targetFilePath || problemList.length === 0) {
      monacoInstance.editor.setModelMarkers(model, 'turbo-compiler', []);
      problemDecorationIdsRef.current = editorInstance.deltaDecorations(problemDecorationIdsRef.current, []);
      hadProblemMarkersRef.current = false;
      return;
    }

    const lineCount = model.getLineCount();
    const matchingProblems = problemList.filter((p) =>
      doesProblemMatchFile(p.file, targetFilePath, workspaceRoot)
    );
    hadProblemMarkersRef.current = matchingProblems.length > 0;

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
            color: isError ? '#ef4444' : '#d97706',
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

    registerTurboMonacoThemes(monaco);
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
      const detail = (event as CustomEvent<{ action?: string; header?: string }>).detail;
      const action = detail?.action;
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
          editor.trigger('menu', 'editor.action.clipboardCutAction', null);
          break;
        case 'copy':
          editor.trigger('menu', 'editor.action.clipboardCopyAction', null);
          break;
        case 'paste':
          void readClipboardText().then((text) => {
            if (!text) return;
            const selection = editor.getSelection();
            if (selection) {
              editor.executeEdits('menu-paste', [{ range: selection, text, forceMoveMarkers: true }]);
            }
          });
          break;
        case 'format': {
          const fmtAction = editor.getAction('editor.action.formatDocument');
          if (fmtAction && fmtAction.isSupported()) {
            void fmtAction.run();
          } else {
            const model = editor.getModel();
            if (model) {
              const { tabSize: tabs, insertSpaces: spaces } = useSettingsStore.getState();
              const indentUnit = spaces ? ' '.repeat(tabs || 2) : '\t';
              const nextValue = formatCppIndentation(model.getValue(), indentUnit);
              if (nextValue !== model.getValue()) {
                editor.executeEdits('auto-format', [
                  { range: model.getFullModelRange(), text: nextValue, forceMoveMarkers: true },
                ]);
              }
            }
          }
          break;
        }
        case 'insert-include': {
          const header = detail?.header?.trim();
          const model = editor.getModel();
          if (!header || !model) break;
          const includeLine = header.startsWith('"') || header.startsWith('<')
            ? `#include ${header}`
            : `#include <${header}>`;
          const text = model.getValue();
          if (text.includes(includeLine)) break;

          const lines = text.split(/\r?\n/);
          let insertLine = 1;
          for (let i = 0; i < Math.min(lines.length, 40); i++) {
            if (/^\s*#include\b/.test(lines[i])) {
              insertLine = i + 2;
            }
          }
          const eol = model.getEOL() || '\n';
          const range = {
            startLineNumber: insertLine,
            startColumn: 1,
            endLineNumber: insertLine,
            endColumn: 1,
          };
          editor.executeEdits('include-library', [
            { range, text: `${includeLine}${eol}`, forceMoveMarkers: true },
          ]);
          editor.revealLineInCenter(insertLine);
          break;
        }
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
  }, [breakpoints, activeLocation, debugStatus, activeFilePath]);

  useEffect(() => {
    preloadLanguageWorker(activeFile?.language);
  }, [activeFile?.language]);

  useEffect(() => {
    const monacoInstance = monacoRef.current;
    if (!monacoInstance) return;
    const openPaths = new Set(openFiles.map((f) => f.path.replace(/\\/g, '/')));
    for (const model of monacoInstance.editor.getModels()) {
      const modelPath = model.uri.path.replace(/^\/([a-zA-Z]:)/, '$1').replace(/^\/+/, '');
      const rawPath = model.uri.path;
      if (!openPaths.has(modelPath) && !openPaths.has(rawPath) && model !== editorRef.current?.getModel()) {
        model.dispose();
      }
    }
  }, [openFiles.length]);

  useEffect(() => {
    if (problems.length === 0 && !hadProblemMarkersRef.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      syncProblemMarkersAndHighlights(editorRef.current, monacoRef.current, activeFilePath, problems, projectPath);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [problems, activeFilePath, activeFile?.content, projectPath]);

  if (!activeFile) return null;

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
              backgroundColor: debugStatus === 'paused' ? 'var(--warning)' : 'var(--success)',
              marginRight: '4px',
            }}
          />
          {debugStatus === 'paused' ? (
            <button
              type="button"
              title="Continue (F5)"
              onClick={continueExecution}
              className="sidebar-icon-action"
              style={{ color: 'var(--success)' }}
            >
              <Play size={14} />
            </button>
          ) : (
            <button
              type="button"
              title="Pause (F6)"
              onClick={pauseExecution}
              className="sidebar-icon-action"
              style={{ color: 'var(--warning)' }}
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
          fontFamily: getCodeFontDefinition(codeFontFamily).stack,
          fontLigatures: getCodeFontDefinition(codeFontFamily).ligatures,
          minimap: { enabled: minimap },
          lineNumbers: lineNumbers ? 'on' : 'off',
          glyphMargin: true,
          wordWrap: wordWrap ? 'on' : 'off',
          tabSize: tabSize,
          insertSpaces: insertSpaces,
          renderWhitespace: renderWhitespace,
          stickyScroll: { enabled: stickyScroll },
          automaticLayout: true,
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          cursorBlinking: 'smooth',
          cursorSmoothCaretAnimation: 'on',
          renderLineHighlight: 'all',
          bracketPairColorization: { enabled: bracketGuides },
          guides: { bracketPairs: bracketGuides, indentation: bracketGuides },
          quickSuggestions: { other: true, comments: false, strings: false },
          suggestSelection: 'first',
          suggest: {
            showWords: true,
            showIcons: true,
            preview: true,
          },
          padding: { top: 8, bottom: 8 },
        }}
      />
    </div>
  );
};
