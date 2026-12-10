import React, { useEffect } from 'react';
import {
  Files,
  Search,
  GitBranch,
  Cpu,
  Library,
  Blocks,
  Bug,
  CircuitBoard,
  RadioTower,
  Settings,
  UserCircle2,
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
    { id: 'explorer', label: 'Explorer (Ctrl+Shift+E)', icon: <Files size={22} strokeWidth={1.65} /> },
    { id: 'search', label: 'Search (Ctrl+Shift+F)', icon: <Search size={22} strokeWidth={1.65} /> },
    { id: 'git', label: 'Source Control (Ctrl+Shift+G)', icon: <GitBranch size={22} strokeWidth={1.65} /> },
    { id: 'debug', label: 'Run and Debug (Ctrl+Shift+D)', icon: <Bug size={22} strokeWidth={1.65} /> },
    { id: 'extensions', label: 'Extensions (Ctrl+Shift+X)', icon: <Blocks size={22} strokeWidth={1.65} /> },
  ];

  const hardwareItems: ActivityItem[] = [
    { id: 'boards', label: 'Board Manager', icon: <CircuitBoard size={21} strokeWidth={1.65} /> },
    { id: 'libraries', label: 'Library Manager', icon: <Library size={21} strokeWidth={1.65} /> },
    { id: 'devices', label: 'Serial & Peripheral Devices', icon: <RadioTower size={21} strokeWidth={1.65} /> },
    { id: 'rtos', label: 'FreeRTOS Dual-Core Studio', icon: <Cpu size={21} strokeWidth={1.65} /> },
  ];

  const renderActivityButton = (item: ActivityItem, extraClass = '') => {
    const isActive = activeView === item.id && sidebarVisible;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveView(item.id)}
        title={item.label}
        aria-label={item.label}
        aria-pressed={isActive}
        className={`activity-item ${extraClass} ${isActive ? 'is-active' : ''}`}
      >
        {isActive && <span className="activity-active-indicator" />}
        {item.icon}
        {item.id === 'git' && gitBadgeCount > 0 && (
          <span className="activity-badge">
            {gitBadgeCount > 99 ? '99+' : gitBadgeCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <nav className="activity-bar" aria-label="Activity Bar">
      {/* Top workspace & embedded tool groups */}
      <div className="activity-primary">
        <div className="activity-group activity-workspace-group" aria-label="Workspace tools">
          {coreItems.map((item) => renderActivityButton(item))}
        </div>

        <div className="activity-divider" role="separator" />

        <div className="activity-group activity-embedded-group" aria-label="Embedded tools">
          {hardwareItems.map((item) => renderActivityButton(item, 'activity-hardware-item'))}
        </div>
      </div>

      {/* Bottom Account & Settings icons */}
      <div className="activity-secondary">
        <button
          type="button"
          onClick={() => setActiveView('accounts')}
          title={
            connected && account
              ? `Accounts — GitHub: ${account.name || account.login}`
              : 'Accounts — Sign in to GitHub'
          }
          aria-label="Accounts"
          aria-pressed={activeView === 'accounts' && sidebarVisible}
          className={`activity-item activity-account ${
            activeView === 'accounts' && sidebarVisible ? 'is-active' : ''
          }`}
        >
          {activeView === 'accounts' && sidebarVisible && (
            <span className="activity-active-indicator" />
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
            <UserCircle2 size={22} strokeWidth={1.65} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          title="Manage / Settings (Ctrl+,)"
          aria-label="Settings"
          className="activity-item activity-settings"
        >
          <Settings size={22} strokeWidth={1.65} />
        </button>
      </div>
    </nav>
  );
};
