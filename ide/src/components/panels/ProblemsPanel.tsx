import React from 'react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';

export const ProblemsPanel: React.FC = () => {
  const { problems, openFileFromDisk } = useEditorStore();
  const { projectPath } = useProjectStore();

  const getSeverityIcon = (severity: 'error' | 'warning' | 'info') => {
    switch (severity) {
      case 'error':
        return <AlertCircle size={14} color="var(--error)" />;
      case 'warning':
        return <AlertTriangle size={14} color="var(--warning)" />;
      case 'info':
      default:
        return <Info size={14} color="var(--info)" />;
    }
  };

  if (problems.length === 0) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '16px',
          color: 'var(--text-muted)',
          fontSize: '13px',
        }}
      >
        <CheckCircle2 size={16} color="var(--success)" />
        <span>No problems have been detected in the workspace.</span>
      </div>
    );
  }

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '6px' }}>
      {problems.map((prob) => (
        <div
          key={prob.id}
          onClick={() => {
            void openFileFromDisk(prob.file, { workspacePath: projectPath }).then(() => {
              window.setTimeout(() => {
                window.dispatchEvent(
                  new CustomEvent('editor:reveal-line', { detail: { line: prob.line, column: prob.column } })
                );
              }, 40);
            });
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '4px 8px',
            borderRadius: 'var(--radius-small)',
            cursor: 'pointer',
            fontSize: '12px',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
            <span style={{ flexShrink: 0, display: 'inline-flex' }}>{getSeverityIcon(prob.severity)}</span>
            <span style={{ color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{prob.message}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '11px', flexShrink: 0 }}>[{prob.source}]</span>
          </div>

          <div style={{ color: 'var(--text-secondary)', fontSize: '11px', flexShrink: 0 }}>
            {prob.file} [{prob.line}, {prob.column}]
          </div>
        </div>
      ))}
    </div>
  );
};
