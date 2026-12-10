import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bug,
  Cpu,
  Hammer,
  Play,
  RotateCcw,
  TerminalSquare,
  Upload,
} from 'lucide-react';
import { SidebarViewHeader } from '../common/SidebarViewHeader';
import { useProjectStore } from '../../stores/projectStore';
import { useEditorStore } from '../../stores/editorStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { notificationService } from '../../services/notificationService';

export const DebugView: React.FC = () => {
  const { boardConfig, buildProgress, startBuild, startUpload, cleanBuild } = useProjectStore();
  const { problems } = useEditorStore();
  const { resetBoard, connection } = useDeviceStore();
  const { setActiveTab } = usePanelStore();
  const { setBottomPanelVisible } = useAppStore();

  const errors = problems.filter((p) => p.severity === 'error');
  const warnings = problems.filter((p) => p.severity === 'warning');

  const handleReset = async () => {
    const res = await resetBoard();
    if (res.success) {
      notificationService.success(`Reset signal sent to ${boardConfig.port || 'target'}`);
    } else {
      notificationService.error(res.error || 'Could not reset target board');
    }
  };

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader title="RUN AND DEBUG" />

      <div className="sidebar-panel-scroll" style={{ padding: '12px', gap: '14px' }}>
        <div className="sidebar-card">
          <div className="sidebar-card-title">
            <Play size={13} color="var(--accent-primary)" />
            <span>Launch Configuration</span>
          </div>
          <div className="sidebar-kv-list">
            <div className="sidebar-kv-row">
              <span>Board</span>
              <strong>{boardConfig.board}</strong>
            </div>
            <div className="sidebar-kv-row">
              <span>Environment</span>
              <strong>{boardConfig.environment}</strong>
            </div>
            <div className="sidebar-kv-row">
              <span>Port</span>
              <strong>{connection.port || boardConfig.port || 'Auto-detect'}</strong>
            </div>
            <div className="sidebar-kv-row">
              <span>Build Status</span>
              <strong>{buildProgress.stage}</strong>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '4px' }}>
            <button
              type="button"
              className="sidebar-btn-primary"
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startBuild();
              }}
            >
              <Hammer size={13} />
              <span>Verify</span>
            </button>
            <button
              type="button"
              className="sidebar-btn-secondary"
              onClick={() => {
                setActiveTab('build');
                setBottomPanelVisible(true);
                void startUpload();
              }}
            >
              <Upload size={13} />
              <span>Flash</span>
            </button>
            <button
              type="button"
              className="sidebar-btn-secondary"
              onClick={() => void handleReset()}
            >
              <RotateCcw size={13} />
              <span>Reset MCU</span>
            </button>
            <button
              type="button"
              className="sidebar-btn-secondary"
              onClick={() => {
                setActiveTab('debug');
                setBottomPanelVisible(true);
              }}
            >
              <TerminalSquare size={13} />
              <span>Console</span>
            </button>
          </div>
        </div>

        <div className="sidebar-card">
          <div className="sidebar-card-title">
            <Bug size={13} color="var(--warning)" />
            <span>Diagnostics Summary</span>
          </div>
          <div style={{ display: 'flex', gap: '12px', fontSize: '12px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--error)' }}>
              <AlertCircle size={13} />
              {errors.length} Errors
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--warning)' }}>
              <AlertTriangle size={13} />
              {warnings.length} Warnings
            </span>
          </div>
          <button
            type="button"
            className="sidebar-btn-secondary"
            onClick={() => {
              setActiveTab('problems');
              setBottomPanelVisible(true);
            }}
          >
            Open Problems Panel
          </button>
        </div>

        <div className="sidebar-card">
          <div className="sidebar-card-title">
            <Cpu size={13} color="var(--success)" />
            <span>Build Cache</span>
          </div>
          <p style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            Clear Ninja incremental build artifacts if switching architectures or debugging linker flags.
          </p>
          <button
            type="button"
            className="sidebar-btn-secondary"
            onClick={() => void cleanBuild()}
          >
            Clean Build Cache
          </button>
        </div>
      </div>
    </div>
  );
};
