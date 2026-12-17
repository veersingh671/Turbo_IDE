import React from 'react';
import {
  GitBranch,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Radio,
  FileCode,
  Bug,
} from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { useGitStore } from '../../stores/gitStore';
import { useDebugStore } from '../../stores/debugStore';

export const StatusBar: React.FC = () => {
  const { cursorPosition, problems, activeFilePath, openFiles } = useEditorStore();
  const { boardConfig } = useProjectStore();
  const { connection } = useDeviceStore();
  const { setActiveTab } = usePanelStore();
  const { setActiveView, setSidebarVisible, setBottomPanelVisible } = useAppStore();
  const { branch, ahead, behind } = useGitStore();
  const { status: debugStatus, activeLocation } = useDebugStore();

  const errorCount = problems.filter((p) => p.severity === 'error').length;
  const warningCount = problems.filter((p) => p.severity === 'warning').length;

  const activeFile = openFiles.find((f) => f.path === activeFilePath);
  const language = activeFile?.language?.toUpperCase() || 'C++';

  return (
    <footer className="statusbar-shell">
      <div className="statusbar-group">
        <button
          type="button"
          className="statusbar-pill is-accent"
          onClick={() => {
            setActiveView('git');
            setSidebarVisible(true);
          }}
          title={`Git Branch: ${branch} (${ahead} ahead, ${behind} behind)`}
        >
          <GitBranch size={12.5} />
          <span>{branch}</span>
          {(ahead > 0 || behind > 0) && (
            <span className="statusbar-sync">
              {ahead > 0 ? `↑${ahead}` : ''}
              {behind > 0 ? `↓${behind}` : ''}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`statusbar-pill ${errorCount > 0 ? 'is-error' : warningCount > 0 ? 'is-warning' : ''}`}
          onClick={() => {
            setActiveTab('problems');
            setBottomPanelVisible(true);
          }}
          title="Problems in workspace"
        >
          {errorCount === 0 && warningCount === 0 ? (
            <>
              <CheckCircle2 size={12.5} style={{ color: 'var(--success)' }} />
              <span>0 Problems</span>
            </>
          ) : (
            <>
              <span className="statusbar-metric">
                <AlertCircle size={12.5} style={{ color: errorCount > 0 ? 'var(--error)' : 'var(--text-muted)' }} />
                <span>{errorCount}</span>
              </span>
              <span className="statusbar-metric">
                <AlertTriangle size={12.5} style={{ color: warningCount > 0 ? 'var(--warning)' : 'var(--text-muted)' }} />
                <span>{warningCount}</span>
              </span>
            </>
          )}
        </button>

        <button
          type="button"
          className="statusbar-pill"
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          title="Select Board"
        >
          <Cpu size={12.5} style={{ color: 'var(--accent-bright)' }} />
          <span>{boardConfig.board}</span>
          <span className="statusbar-muted">· {boardConfig.environment}</span>
        </button>

        <button
          type="button"
          className={`statusbar-pill ${connection.isConnected ? 'is-live' : ''}`}
          onClick={() => {
            setActiveTab('serial');
            setBottomPanelVisible(true);
          }}
          title="Target Serial Port and Baud Rate"
        >
          <Radio size={12.5} style={{ color: connection.isConnected ? 'var(--success)' : 'var(--text-muted)' }} />
          <span>
            {connection.port ? `${connection.port} · ${connection.baudRate} bps` : 'No port selected'}
          </span>
        </button>

        {(debugStatus === 'paused' || debugStatus === 'running' || debugStatus === 'starting') && (
          <button
            type="button"
            className={`statusbar-pill ${debugStatus === 'paused' ? 'is-warning' : 'is-live'}`}
            onClick={() => {
              setActiveView('debug');
              setSidebarVisible(true);
              setActiveTab('debug');
              setBottomPanelVisible(true);
            }}
            title="Click to focus Run and Debug"
          >
            <Bug size={12.5} />
            <span>
              {debugStatus === 'paused' && activeLocation
                ? `Paused (${activeLocation.file.split('/').pop()}:${activeLocation.line})`
                : `Debug: ${debugStatus.toUpperCase()}`}
            </span>
          </button>
        )}
      </div>

      <div className="statusbar-group">
        <span className="statusbar-item is-tabular" title="Current Line & Column">
          Ln {cursorPosition.lineNumber}, Col {cursorPosition.column}
        </span>
        <span className="statusbar-item" title="File Encoding">
          UTF-8
        </span>
        <span className="statusbar-item" title="Line Sequence">
          CRLF
        </span>
        <span className="statusbar-pill is-lang" title="Language Mode">
          <FileCode size={12.5} style={{ color: 'var(--accent-bright)' }} />
          <span>{language}</span>
        </span>
      </div>
    </footer>
  );
};
