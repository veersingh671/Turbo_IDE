import React, { useEffect } from 'react';
import {
  Files,
  Search,
  GitBranch,
  Cpu,
  LayoutGrid,
  Library,
  Plug,
  Bug,
  RadioTower,
  Settings,
  Github,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useGitStore } from '../../stores/gitStore';
import { ActivityView } from '../../types/workbench';
import { useAccountStore } from '../../stores/accountStore';

interface ActivityItem {
  id: ActivityView;
  label: string;
  icon: React.ReactNode;
}

export const ActivityBar: React.FC = () => {
  const { activeView, setActiveView, sidebarVisible, setSettingsModalOpen } = useAppStore();
  const { staged, unstaged, untracked } = useGitStore();
  const { connected, account, refresh: refreshAccount } = useAccountStore();
  const gitBadgeCount = staged.length + unstaged.length + untracked.length;

  useEffect(() => {
    refreshAccount();
  }, [refreshAccount]);

  const coreItems: ActivityItem[] = [
    { id: 'explorer', label: 'Explorer (Ctrl+Shift+E)', icon: <Files size={20} /> },
    { id: 'search', label: 'Search (Ctrl+Shift+F)', icon: <Search size={20} /> },
    { id: 'git', label: 'Source Control (Ctrl+Shift+G)', icon: <GitBranch size={20} /> },
    { id: 'debug', label: 'Run and Debug (Ctrl+Shift+D)', icon: <Bug size={20} /> },
    { id: 'extensions', label: 'Extensions', icon: <Plug size={20} /> },
  ];

  const hardwareItems: ActivityItem[] = [
    { id: 'rtos', label: 'FreeRTOS Dual-Core Studio', icon: <Cpu size={20} /> },
    { id: 'boards', label: 'Board Manager', icon: <LayoutGrid size={20} /> },
    { id: 'libraries', label: 'Library Manager', icon: <Library size={20} /> },
    { id: 'devices', label: 'Serial & Peripheral Devices', icon: <RadioTower size={20} /> },
  ];

  return (
    <div
      className="activity-bar"
      style={{
        width: 'var(--activity-width)',
        backgroundColor: 'var(--bg-activity)',
        borderRight: '1px solid var(--border-primary)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '0',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      {/* Top action icons */}
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        {coreItems.map((item) => {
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
                height: '48px',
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
                    top: '0',
                    bottom: '0',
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
        {hardwareItems.map((item) => {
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
                height: '48px',
                cursor: 'pointer',
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {isActive && (
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '2px', backgroundColor: 'var(--accent-primary)' }} />
              )}
              {item.icon}
            </div>
          );
        })}
      </div>

      {/* Bottom Settings icon */}
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
        <div
          onClick={() => setActiveView('accounts')}
          title={connected && account ? `Accounts — GitHub: ${account.name || account.login}` : 'Accounts — Sign in to GitHub'}
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            height: '48px',
            cursor: 'pointer',
            color: activeView === 'accounts' && sidebarVisible ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          {activeView === 'accounts' && sidebarVisible && (
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '2px', backgroundColor: 'var(--accent-primary)' }} />
          )}
          {connected && account?.avatarUrl ? (
            <img
              src={account.avatarUrl}
              alt={account.login}
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                border: '1px solid var(--border-primary)',
              }}
            />
          ) : (
            <Github size={20} />
          )}
        </div>
        <div
          onClick={() => setSettingsModalOpen(true)}
          title="Settings (Ctrl+,)"
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            height: '48px',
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
