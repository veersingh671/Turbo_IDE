import React from 'react';
import { X, Circle, FileCode, Settings, FileText } from 'lucide-react';
import { EditorFile } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';

interface EditorTabProps {
  file: EditorFile;
  isActive: boolean;
}

export const EditorTab: React.FC<EditorTabProps> = ({ file, isActive }) => {
  const { setActiveFile, closeFile } = useEditorStore();

  const getIcon = () => {
    if (file.name.endsWith('.ini')) return <Settings size={13} color="#CCA700" />;
    if (file.name.endsWith('.md')) return <FileText size={13} color="#9D9D9D" />;
    return <FileCode size={13} color="#569CD6" />;
  };

  return (
    <div
      onClick={() => setActiveFile(file.path)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '6px',
        padding: '0 12px',
        height: 'var(--editor-tabs-height)',
        backgroundColor: isActive ? 'var(--bg-editor-active)' : 'var(--bg-editor-tab)',
        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
        borderRight: '1px solid var(--border-secondary)',
        borderTop: 'none',
        boxShadow: isActive ? 'inset 0 -1px 0 var(--accent-primary)' : 'none',
        cursor: 'pointer',
        fontSize: '13px',
        userSelect: 'none',
        flexShrink: 0,
      }}
      className="transition-fast"
    >
      {getIcon()}
      <span>{file.name}</span>

      {/* Dirty dot or Close button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '16px',
          height: '16px',
          borderRadius: '2px',
          marginLeft: '4px',
        }}
        onClick={(e) => {
          e.stopPropagation();
          closeFile(file.path);
        }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        {file.isDirty ? (
          <Circle size={8} fill="var(--text-primary)" color="var(--text-primary)" />
        ) : (
          <X size={12} color="var(--text-muted)" />
        )}
      </div>
    </div>
  );
};
