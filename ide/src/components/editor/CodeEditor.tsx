import React, { useEffect, useRef } from 'react';
import MonacoEditor, { OnMount } from '@monaco-editor/react';
import { useEditorStore } from '../../stores/editorStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { Code2 } from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useProjectStore } from '../../stores/projectStore';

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
    monaco.editor.setTheme(theme === 'darcula' ? 'darcula' : theme === 'dark' ? 'vs-dark' : 'light');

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
    monaco.editor.setTheme(theme === 'darcula' ? 'darcula' : theme === 'dark' ? 'vs-dark' : 'light');
  }, [theme]);

  if (!activeFile) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          backgroundColor: 'var(--bg-main)',
          color: 'var(--text-muted)',
          gap: '18px',
        }}
      >
        <div
          style={{
            width: '68px',
            height: '68px',
            borderRadius: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-primary)',
          }}
        >
          <Code2 size={36} color="#569CD6" strokeWidth={1.5} />
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '20px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>CircuitForge</div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Embedded development workspace</div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setNewProjectModalOpen(true)}
            style={{ padding: '7px 12px', borderRadius: '5px', background: 'var(--accent-primary)', color: '#fff', fontSize: '12px' }}
          >
            New Project
          </button>
          <button
            onClick={openProjectFolder}
            style={{ padding: '7px 12px', borderRadius: '5px', background: 'var(--bg-hover)', color: 'var(--text-primary)', border: '1px solid var(--border-primary)', fontSize: '12px' }}
          >
            Open Folder
          </button>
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
        theme={theme === 'darcula' ? 'darcula' : theme === 'dark' ? 'vs-dark' : 'light'}
        onMount={handleEditorDidMount}
        onChange={(val) => {
          if (val !== undefined && activeFile) {
            updateFileContent(activeFile.path, val);
          }
        }}
        options={{
          fontSize: editorFontSize,
          lineHeight: editorLineHeight,
          fontFamily: "Consolas, 'Courier New', monospace",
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
