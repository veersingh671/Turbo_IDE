import React from 'react';
import { X, Circle } from 'lucide-react';
import { EditorFile } from '../../types/editor';
import { useEditorStore } from '../../stores/editorStore';
import { FileLanguageIcon } from '../explorer/FileLanguageIcon';

interface EditorTabProps {
  file: EditorFile;
  isActive: boolean;
}

export const EditorTab: React.FC<EditorTabProps> = ({ file, isActive }) => {
  const { setActiveFile, closeFile } = useEditorStore();

  return (
    <div
      onClick={() => setActiveFile(file.path)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '0 14px',
        height: 'var(--editor-tabs-height)',
        backgroundColor: isActive ? 'var(--bg-editor-active)' : 'var(--bg-editor-tab)',
        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
        borderRight: '1px solid var(--border-secondary)',
        borderTop: 'none',
        boxShadow: isActive ? 'inset 0 -2px 0 var(--accent-primary)' : 'none',
        cursor: 'pointer',
        fontSize: '13.5px',
        userSelect: 'none',
        flexShrink: 0,
      }}
      className="transition-fast"
    >
      <FileLanguageIcon fileName={file.name} size={15} />
      <span>{file.name}</span>

      {/* Dirty dot or Close button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '18px',
          height: '18px',
          borderRadius: '3px',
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
          <X size={13} color="var(--text-muted)" />
        )}
      </div>
    </div>
  );
};
