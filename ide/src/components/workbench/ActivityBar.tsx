import React from 'react';
import {
  Files,
  Search,
  Github,
  GitBranch,
  Cpu,
  LayoutGrid,
  Library,
  Plug,
  Bug,
  RadioTower,
  Settings,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useGitStore } from '../../stores/gitStore';
import { ActivityView } from '../../types/workbench';

interface ActivityItem {
  id: ActivityView;
  label: string;
  icon: React.ReactNode;
}

export const ActivityBar: React.FC = () => {
  const { activeView, setActiveView, sidebarVisible } = useAppStore();
  const { staged, unstaged, untracked } = useGitStore();
  const gitBadgeCount = staged.length + unstaged.length + untracked.length;

  const topItems: ActivityItem[] = [
    { id: 'explorer', label: 'Explorer (Ctrl+Shift+E)', icon: <Files size={20} /> },
    { id: 'search', label: 'Search (Ctrl+Shift+F)', icon: <Search size={20} /> },
    { id: 'git', label: 'GitHub & Source Control (Ctrl+Shift+G)', icon: <Github size={20} /> },
    { id: 'rtos', label: 'FreeRTOS Dual-Core Studio (Core 0 / Core 1)', icon: <Cpu size={20} /> },
    { id: 'boards', label: 'Board Manager', icon: <LayoutGrid size={20} /> },
    { id: 'libraries', label: 'Library Manager', icon: <Library size={20} /> },
    { id: 'extensions', label: 'Extensions', icon: <Plug size={20} /> },
    { id: 'debug', label: 'Run & Debug (F5)', icon: <Bug size={20} /> },
    { id: 'devices', label: 'Serial & Peripheral Devices', icon: <RadioTower size={20} /> },
  ];

  return (
    <div
      style={{
        width: 'var(--activity-width)',
        backgroundColor: 'var(--bg-activity)',
        borderRight: '1px solid var(--border-primary)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '6px 0 8px',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      {/* Top action icons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', width: '100%' }}>
        {topItems.map((item) => {
          const isActive = activeView === item.id && sidebarVisible;
          return (
            <div
              key={item.id}
              onClick={() => setActiveView(item.id)}
              title={item.label}
              style={{
                position: 'relative',
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '44px',
                cursor: 'pointer',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                transition: 'color 150ms ease',
              }}
              onMouseEnter={(e) => {
                if (!isActive) e.currentTarget.style.color = 'var(--text-primary)';
              }}
              onMouseLeave={(e) => {
                if (!isActive) e.currentTarget.style.color = 'var(--text-secondary)';
              }}
            >
              {/* 2px blue vertical active indicator */}
              {isActive && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '4px',
                    bottom: '4px',
                    width: '2px',
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              )}
              {item.icon}
              {item.id === 'git' && gitBadgeCount > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '8px',
                    minWidth: '15px',
                    height: '15px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--accent-primary)',
                    color: '#ffffff',
                    fontSize: '9px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0 3px',
                  }}
                >
                  {gitBadgeCount > 99 ? '99+' : gitBadgeCount}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Settings icon */}
      <div style={{ width: '100%' }}>
        <div
          onClick={() => setActiveView('settings')}
          title="Settings (Ctrl+,)"
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            height: '40px',
            cursor: 'pointer',
            color: activeView === 'settings' && sidebarVisible ? '#ffffff' : 'var(--text-secondary)',
            transition: 'color 150ms ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
          onMouseLeave={(e) => {
            if (activeView !== 'settings' || !sidebarVisible) {
              e.currentTarget.style.color = 'var(--text-secondary)';
            }
          }}
        >
          {activeView === 'settings' && sidebarVisible && (
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: '4px',
                bottom: '4px',
                width: '2px',
                backgroundColor: 'var(--accent-primary)',
              }}
            />
          )}
          <Settings size={20} />
        </div>
      </div>
    </div>
  );
};
