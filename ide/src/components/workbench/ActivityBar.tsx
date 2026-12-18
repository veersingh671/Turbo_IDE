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
import { useDeviceStore } from '../../stores/deviceStore';
import { ActivityView } from '../../types/workbench';
import { useAccountStore } from '../../stores/accountStore';

interface ActivityItem {
  id: ActivityView;
  label: string;
  icon: React.ReactNode;
}

export const ActivityBar: React.FC = () => {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);
  const sidebarVisible = useAppStore((s) => s.sidebarVisible);
  const setSettingsModalOpen = useAppStore((s) => s.setSettingsModalOpen);

  const stagedCount = useGitStore((s) => s.staged.length);
  const unstagedCount = useGitStore((s) => s.unstaged.length);
  const untrackedCount = useGitStore((s) => s.untracked.length);
  const isSerialConnected = useDeviceStore((state) => state.connection.isConnected);
  const connected = useAccountStore((s) => s.connected);
  const account = useAccountStore((s) => s.account);
  const refreshAccount = useAccountStore((s) => s.refresh);
  const gitBadgeCount = stagedCount + unstagedCount + untrackedCount;

  useEffect(() => {
    refreshAccount();
  }, [refreshAccount]);

  const coreItems: ActivityItem[] = [
    { id: 'explorer', label: 'Explorer (Ctrl+Shift+E)', icon: <Files size={20} strokeWidth={1.7} /> },
    { id: 'search', label: 'Search (Ctrl+Shift+F)', icon: <Search size={20} strokeWidth={1.7} /> },
    { id: 'git', label: 'Source Control (Ctrl+Shift+G)', icon: <GitBranch size={20} strokeWidth={1.7} /> },
    { id: 'debug', label: 'Run and Debug (Ctrl+Shift+D)', icon: <Bug size={20} strokeWidth={1.7} /> },
    { id: 'extensions', label: 'Extensions (Ctrl+Shift+X)', icon: <Blocks size={20} strokeWidth={1.7} /> },
  ];

  const hardwareItems: ActivityItem[] = [
    { id: 'boards', label: 'Board Manager', icon: <CircuitBoard size={19} strokeWidth={1.7} /> },
    { id: 'libraries', label: 'Library Manager', icon: <Library size={19} strokeWidth={1.7} /> },
    { id: 'devices', label: 'Serial & Peripheral Devices', icon: <RadioTower size={19} strokeWidth={1.7} /> },
    { id: 'rtos', label: 'FreeRTOS Dual-Core Studio', icon: <Cpu size={19} strokeWidth={1.7} /> },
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
        {item.id === 'devices' && isSerialConnected && (
          <span className="activity-live-dot" title="Serial port connected" />
        )}
      </button>
    );
  };

  return (
    <nav className="activity-bar" aria-label="Activity Bar">
      <div className="activity-primary">
        <div className="activity-group activity-workspace-group" aria-label="Workspace tools">
          <span className="activity-group-tag is-muted">DEV</span>
          {coreItems.map((item) => renderActivityButton(item))}
        </div>

        <div className="activity-embedded-pill" aria-label="Hardware Studio">
          <span className="activity-group-tag">IOT</span>
          {hardwareItems.map((item) => renderActivityButton(item, 'activity-hardware-item'))}
        </div>
      </div>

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
                width: '22px',
                height: '22px',
                borderRadius: '50%',
                border: '1px solid var(--border-primary)',
              }}
            />
          ) : (
            <UserCircle2 size={20} strokeWidth={1.7} />
          )}
        </button>

        <button
          type="button"
          onClick={() => setSettingsModalOpen(true)}
          title="Manage / Settings (Ctrl+,)"
          aria-label="Settings"
          className="activity-item activity-settings"
        >
          <Settings size={20} strokeWidth={1.7} />
        </button>
      </div>
    </nav>
  );
};
