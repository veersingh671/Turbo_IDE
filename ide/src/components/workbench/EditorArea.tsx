import React from 'react';
import { EditorTabs } from '../editor/EditorTabs';
import { CodeEditor } from '../editor/CodeEditor';
import { useEditorStore } from '../../stores/editorStore';
import { useAppStore } from '../../stores/appStore';
import { ChevronRight, Sparkles, Cpu } from 'lucide-react';
import { SketchOverview } from '../explorer/SketchOverview';
import { FileLanguageIcon } from '../explorer/FileLanguageIcon';

export const EditorArea: React.FC = () => {
  const { activeFilePath } = useEditorStore();
  const { setInoConverterModalOpen } = useAppStore();
  const parts = activeFilePath ? activeFilePath.replace(/\\/g, '/').split('/').filter(Boolean) : [];
  const isIno = activeFilePath ? /\.ino$/i.test(activeFilePath) : false;
  const isSketchOverview = activeFilePath === 'virtual://sketch-overview';

  return (
    <div
      className="editor-surface"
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

      {isIno && !isSketchOverview && (
        <div
          style={{
            backgroundColor: 'rgba(0, 191, 165, 0.12)',
            borderBottom: '1px solid rgba(0, 191, 165, 0.25)',
            padding: '8px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '13px',
            color: 'var(--text-primary)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={16} color="#00bfa5" />
            <span>
              <strong>Arduino Sketch (.ino) detected:</strong> Convert to auto-resolve libraries, generate C++ headers, and compile.
            </span>
          </div>
          <button
            onClick={() => setInoConverterModalOpen(true, activeFilePath || undefined)}
            style={{
              backgroundColor: '#00bfa5',
              color: '#fff',
              border: 'none',
              borderRadius: '5px',
              padding: '5px 14px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 2px 6px rgba(0, 191, 165, 0.3)',
            }}
          >
            <Cpu size={14} />
            Convert Sketch & Add Libraries
          </button>
        </div>
      )}

      {activeFilePath && !isSketchOverview && (
        <div
          style={{
            height: '26px',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            padding: '0 14px',
            borderBottom: '1px solid rgba(128, 128, 128, 0.1)',
            backgroundColor: 'var(--bg-main)',
            color: 'var(--text-muted)',
            fontSize: '12px',
            overflow: 'hidden',
          }}
        >
          {parts.map((part, index) => (
            <React.Fragment key={`${part}-${index}`}>
              {index > 0 && <ChevronRight size={12} strokeWidth={1.5} />}
              {index === parts.length - 1 ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)' }}>
                  <FileLanguageIcon fileName={part} size={14} />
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
        {isSketchOverview ? <SketchOverview filePath={activeFilePath} /> : <CodeEditor />}
      </div>
    </div>
  );
};
