import React from 'react';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { useEditorStore } from '../../stores/editorStore';
import { BottomPanelTab } from '../../types/workbench';
import { ProblemsPanel } from '../panels/ProblemsPanel';
import { OutputPanel } from '../panels/OutputPanel';
import { TerminalPanel } from '../panels/TerminalPanel';
import { SerialMonitor } from '../panels/SerialMonitor';
import { SerialPlotter } from '../panels/SerialPlotter';
import { BuildMonitor } from '../panels/BuildMonitor';
import { DebugConsole } from '../panels/DebugConsole';
import {
  X,
  AlertCircle,
  FileText,
  Bug,
  Terminal,
  Radio,
  Activity,
  Hammer,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { IconButton } from '../common/IconButton';

interface TabItem {
  id: BottomPanelTab;
  label: string;
  icon: React.ReactNode;
}

export const BottomPanel: React.FC = () => {
  const { activeTab, setActiveTab } = usePanelStore();
  const { bottomPanelVisible, toggleBottomPanel, bottomPanelMaximized, toggleBottomPanelMaximized } = useAppStore();
  const problems = useEditorStore((state) => state.problems);

  if (!bottomPanelVisible) return null;

  const problemCount = problems.length;
  const errorCount = problems.filter((p) => p.severity === 'error').length;

  const tabs: TabItem[] = [
    { id: 'terminal', label: 'Terminal', icon: <Terminal size={13} /> },
    { id: 'problems', label: 'Problems', icon: <AlertCircle size={13} /> },
    { id: 'output', label: 'Output', icon: <FileText size={13} /> },
    { id: 'debug', label: 'Debug Console', icon: <Bug size={13} /> },
    { id: 'serial', label: 'Serial Monitor', icon: <Radio size={13} /> },
    { id: 'plotter', label: 'Serial Plotter', icon: <Activity size={13} /> },
    { id: 'build', label: 'Build Monitor', icon: <Hammer size={13} /> },
  ];

  const renderNonTerminalTabContent = () => {
    switch (activeTab) {
      case 'problems':
        return <ProblemsPanel />;
      case 'output':
        return <OutputPanel />;
      case 'serial':
        return <SerialMonitor />;
      case 'plotter':
        return <SerialPlotter />;
      case 'build':
        return <BuildMonitor />;
      case 'debug':
        return <DebugConsole />;
      default:
        return <SerialMonitor />;
    }
  };

  return (
    <div className="bottom-panel-surface">
      <div className="bottom-panel-header">
        <div className="bottom-panel-tabs">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`bottom-panel-tab ${isActive ? 'is-active' : ''}`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.id === 'problems' && problemCount > 0 && (
                  <span className={`bottom-panel-badge ${errorCount > 0 ? 'is-error' : 'is-warning'}`}>
                    {problemCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="bottom-panel-controls">
          <IconButton
            size="sm"
            title={bottomPanelMaximized ? 'Restore Panel Size' : 'Maximize Panel'}
            icon={bottomPanelMaximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            onClick={toggleBottomPanelMaximized}
          />
          <IconButton
            size="sm"
            title="Close Panel (Ctrl+`)"
            icon={<X size={15} />}
            onClick={toggleBottomPanel}
          />
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <div style={{ display: activeTab === 'terminal' ? 'block' : 'none', height: '100%', width: '100%' }}>
          <TerminalPanel />
        </div>
        {activeTab !== 'terminal' && renderNonTerminalTabContent()}
      </div>
    </div>
  );
};
