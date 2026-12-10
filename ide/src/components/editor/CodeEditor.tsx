import React, { useEffect, useRef } from 'react';
import MonacoEditor, { OnMount } from '@monaco-editor/react';
import { useEditorStore } from '../../stores/editorStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { FolderOpen, Rocket, TerminalSquare, Wrench } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';
import { CircuitForgeLogo } from '../common/BrandLogo';

const getMonacoTheme = (theme: string) => theme === 'light' || theme === 'solarized' ? 'light' : theme === 'darcula' ? 'darcula' : 'vs-dark';

export const CodeEditor: React.FC = () => {
  const { openFiles, activeFilePath, updateFileContent, setCursorPosition } = useEditorStore();
  const { theme, editorFontSize, editorLineHeight, minimap, lineNumbers, wordWrap, tabSize } = useSettingsStore();

  const activeFile = openFiles.find((f) => f.path === activeFilePath);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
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

    // Listen to cursor position changes to update status bar
    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });
  };

  useEffect(() => {
    if (!monacoRef.current) return;
    const monaco = monacoRef.current;
    monaco.editor.setTheme(getMonacoTheme(theme));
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
    window.addEventListener('editor:reveal-line', onRevealLine);
    return () => window.removeEventListener('editor:reveal-line', onRevealLine);
  }, []);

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
          <CircuitForgeLogo size={56} />
        </div>
        <div className="welcome-copy" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '26px', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '8px', letterSpacing: '-0.02em' }}>Build something real.</div>
          <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Your embedded workspace is ready when you are.</div>
        </div>
        <div className="welcome-actions" style={{ display: 'flex', gap: '12px' }}>
          <button
            onClick={() => setNewProjectModalOpen(true)}
            className="welcome-primary-action"
            style={{ padding: '9px 18px', borderRadius: '8px', background: 'var(--accent-primary)', color: '#fff', fontSize: '13.5px', fontWeight: 600 }}
          >
            <Rocket size={16} />
            New Project
          </button>
          <button
            onClick={openProjectFolder}
            className="welcome-secondary-action"
            style={{ padding: '9px 18px', borderRadius: '8px', background: 'var(--bg-hover)', color: 'var(--text-primary)', border: '1px solid var(--border-primary)', fontSize: '13.5px', fontWeight: 600 }}
          >
            <FolderOpen size={16} />
            Open Folder
          </button>
        </div>
        <div className="welcome-shortcuts">
          <span><Wrench size={14} /> Verify &amp; upload firmware</span>
          <span><TerminalSquare size={14} /> Monitor serial output</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <MonacoEditor
        height="100%"
        language={activeFile.language || 'cpp'}
        value={activeFile.content}
        theme={getMonacoTheme(theme)}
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
