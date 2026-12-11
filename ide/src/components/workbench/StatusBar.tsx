import React from 'react';
import {
  GitBranch,
  AlertCircle,
  AlertTriangle,
  Cpu,
  Radio,
  FileCode,
  Check,
} from 'lucide-react';
import { useEditorStore } from '../../stores/editorStore';
import { useProjectStore } from '../../stores/projectStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { useGitStore } from '../../stores/gitStore';
import { useDebugStore } from '../../stores/debugStore';
import { notificationService } from '../../services/notificationService';

export const StatusBar: React.FC = () => {
  const { cursorPosition, problems, activeFilePath, openFiles } = useEditorStore();
  const { boardConfig } = useProjectStore();
  const { connection } = useDeviceStore();
  const { setActiveTab } = usePanelStore();
  const { setActiveView, setSidebarVisible, setBottomPanelVisible } = useAppStore();
  const { branch, ahead, behind, isPushing, isPulling } = useGitStore();
  const { status: debugStatus, activeLocation } = useDebugStore();

  const errorCount = problems.filter((p) => p.severity === 'error').length;
  const warningCount = problems.filter((p) => p.severity === 'warning').length;

  const activeFile = openFiles.find((f) => f.path === activeFilePath);
  const language = activeFile?.language?.toUpperCase() || 'C++';

  const itemStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '0 10px',
    height: '100%',
    cursor: 'pointer',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 500,
    userSelect: 'none',
    transition: 'background-color 150ms ease',
  };

  return (
    <div
      className="statusbar-shell"
      style={{
        height: 'var(--statusbar-height, 26px)',
        backgroundColor: 'var(--accent-active)',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 6px',
        fontSize: '12px',
        userSelect: 'none',
        flexShrink: 0,
        zIndex: 50,
      }}
    >
      {/* Left items */}
      <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        {/* Git branch & sync indicator */}
        <div
          style={itemStyle}
          onClick={() => {
            setActiveView('git');
            setSidebarVisible(true);
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title={`Git Branch: ${branch} (${ahead} ahead, ${behind} behind)`}
        >
          <GitBranch size={14} />
          <span>{branch}</span>
          {(ahead > 0 || behind > 0) && (
            <span style={{ fontSize: '11px', opacity: 0.95, fontWeight: 600 }}>
              {ahead > 0 ? `↑${ahead}` : ''}
              {behind > 0 ? `↓${behind}` : ''}
            </span>
          )}
        </div>

        {/* Error / Warning count */}
        <div
          style={itemStyle}
          onClick={() => {
            setActiveTab('problems');
            setBottomPanelVisible(true);
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title="Problems in workspace"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
            <AlertCircle size={13} />
            <span>{errorCount}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px', marginLeft: '6px' }}>
            <AlertTriangle size={13} />
            <span>{warningCount}</span>
          </div>
        </div>

        {/* Board indicator */}
        <div
          style={itemStyle}
          onClick={() => {
            setActiveView('boards');
            setSidebarVisible(true);
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title="Select Board"
        >
          <Cpu size={14} />
          <span>{boardConfig.board}</span>
        </div>

        {/* Environment indicator */}
        <div
          style={itemStyle}
          title="Turbo IDE Target Environment"
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <span>env: {boardConfig.environment}</span>
        </div>

        {/* Serial Port & Baud */}
        <div
          style={itemStyle}
          onClick={() => {
            setActiveTab('serial');
            setBottomPanelVisible(true);
          }}
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          title="Target Serial Port and Baud Rate"
        >
          <Radio size={13} />
          <span>
            {connection.port ? `${connection.port} (${connection.baudRate} bps)` : 'No port selected'}
          </span>
        </div>

        {/* Active Debug Session Indicator */}
        {(debugStatus === 'paused' || debugStatus === 'running' || debugStatus === 'starting') && (
          <div
            style={{
              ...itemStyle,
              backgroundColor: debugStatus === 'paused' ? 'rgba(250, 204, 21, 0.22)' : 'rgba(34, 197, 94, 0.22)',
            }}
            onClick={() => {
              setActiveView('debug');
              setSidebarVisible(true);
              setActiveTab('debug');
              setBottomPanelVisible(true);
            }}
            title="Click to focus Run and Debug"
          >
            <span>
              {debugStatus === 'paused' && activeLocation
                ? `Debug Paused (${activeLocation.file.split('/').pop()}:${activeLocation.line})`
                : `Debug: ${debugStatus.toUpperCase()}`}
            </span>
          </div>
        )}
      </div>

      {/* Right items */}
      <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
        {/* Cursor Position */}
        <div
          style={itemStyle}
          title="Current Line & Column"
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <span>
            Ln {cursorPosition.lineNumber}, Col {cursorPosition.column}
          </span>
        </div>

        {/* Encoding */}
        <div
          style={itemStyle}
          title="File Encoding"
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <span>UTF-8</span>
        </div>

        {/* Line Ending */}
        <div
          style={itemStyle}
          title="Line Sequence"
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <span>CRLF</span>
        </div>

        {/* Language */}
        <div
          style={itemStyle}
          title="Select Language Mode"
          onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--accent-hover)')}
          onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
        >
          <FileCode size={13} />
          <span>{language}</span>
        </div>
      </div>
    </div>
  );
};
