import React from 'react';
import { usePanelStore } from '../../stores/panelStore';
import { useAppStore } from '../../stores/appStore';
import { BottomPanelTab } from '../../types/workbench';
import { ProblemsPanel } from '../panels/ProblemsPanel';
import { OutputPanel } from '../panels/OutputPanel';
import { TerminalPanel } from '../panels/TerminalPanel';
import { SerialMonitor } from '../panels/SerialMonitor';
import { SerialPlotter } from '../panels/SerialPlotter';
import { BuildMonitor } from '../panels/BuildMonitor';
import { DebugConsole } from '../panels/DebugConsole';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { IconButton } from '../common/IconButton';

interface TabItem {
  id: BottomPanelTab;
  label: string;
}

export const BottomPanel: React.FC = () => {
  const { activeTab, setActiveTab } = usePanelStore();
  const { bottomPanelVisible, toggleBottomPanel } = useAppStore();

  if (!bottomPanelVisible) return null;

  const tabs: TabItem[] = [
    { id: 'problems', label: 'PROBLEMS' },
    { id: 'output', label: 'OUTPUT' },
    { id: 'debug', label: 'DEBUG CONSOLE' },
    { id: 'terminal', label: 'TERMINAL' },
    { id: 'serial', label: 'SERIAL MONITOR' },
    { id: 'plotter', label: 'SERIAL PLOTTER' },
    { id: 'build', label: 'BUILD MONITOR' },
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
    <div
      className="bottom-panel-surface"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-panel)',
        borderTop: '1px solid var(--border-primary)',
        overflow: 'hidden',
      }}
    >
      {/* Panel Tab Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: '38px',
          borderBottom: '1px solid var(--border-secondary)',
          backgroundColor: 'var(--bg-sidebar)',
          padding: '0 12px',
          userSelect: 'none',
        }}
      >
        {/* Tab Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: '4px' }}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  position: 'relative',
                  height: '100%',
                  padding: '0 14px',
                  fontSize: '12px',
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  borderBottom: isActive ? '2px solid var(--accent-primary)' : '2px solid transparent',
                  cursor: 'pointer',
                  transition: 'color 120ms ease',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) e.currentTarget.style.color = 'var(--text-primary)';
                }}
                onMouseLeave={(e) => {
                  if (!isActive) e.currentTarget.style.color = 'var(--text-secondary)';
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Panel controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton
            size="sm"
            title="Close Panel (Ctrl+`)"
            icon={<X size={15} />}
            onClick={toggleBottomPanel}
          />
        </div>
      </div>

      {/* Panel Content Area: keep TerminalPanel mounted across tab switches so active PTY shells stay alive */}
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <div style={{ display: activeTab === 'terminal' ? 'block' : 'none', height: '100%', width: '100%' }}>
          <TerminalPanel />
        </div>
        {activeTab !== 'terminal' && renderNonTerminalTabContent()}
      </div>
    </div>
  );
};
