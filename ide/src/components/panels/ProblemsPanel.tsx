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
            padding: '4px 8px',
            borderRadius: 'var(--radius-small)',
            cursor: 'pointer',
            fontSize: '12px',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {getSeverityIcon(prob.severity)}
            <span style={{ color: 'var(--text-primary)' }}>{prob.message}</span>
            <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>[{prob.source}]</span>
          </div>

          <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
            {prob.file} [{prob.line}, {prob.column}]
          </div>
        </div>
      ))}
    </div>
  );
};
