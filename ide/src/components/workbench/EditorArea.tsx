import React from 'react';
import { EditorTabs } from '../editor/EditorTabs';
import { CodeEditor } from '../editor/CodeEditor';
import { useEditorStore } from '../../stores/editorStore';
import { ChevronRight, FileCode2 } from 'lucide-react';

export const EditorArea: React.FC = () => {
  const { activeFilePath } = useEditorStore();
  const parts = activeFilePath ? activeFilePath.replace(/\\/g, '/').split('/').filter(Boolean) : [];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-main)',
        overflow: 'hidden',
      }}
    >
      <EditorTabs />
      {activeFilePath && (
        <div
          style={{
            height: '24px',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            padding: '0 12px',
            borderBottom: '1px solid rgba(128, 128, 128, 0.08)',
            backgroundColor: 'var(--bg-main)',
            color: 'var(--text-muted)',
            fontSize: '11px',
            overflow: 'hidden',
          }}
        >
          {parts.map((part, index) => (
            <React.Fragment key={`${part}-${index}`}>
              {index > 0 && <ChevronRight size={10} strokeWidth={1.5} />}
              {index === parts.length - 1 ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)' }}>
                  <FileCode2 size={12} color="#569CD6" />
                  {part}
                </span>
              ) : (
                <span style={{ whiteSpace: 'nowrap' }}>{part}</span>
              )}
            </React.Fragment>
          ))}
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <CodeEditor />
      </div>
    </div>
  );
};
