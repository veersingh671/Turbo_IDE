import React from 'react';
import { EditorTabs } from '../editor/EditorTabs';
import { CodeEditor } from '../editor/CodeEditor';

export const EditorArea: React.FC = () => {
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
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <CodeEditor />
      </div>
    </div>
  );
};
