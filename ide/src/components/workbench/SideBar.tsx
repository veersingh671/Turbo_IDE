import React from 'react';
import { useAppStore } from '../../stores/appStore';
import { Explorer } from '../explorer/Explorer';
import { SearchView } from '../explorer/SearchView';
import { GitView } from '../explorer/GitView';
import { RTOSStudio } from '../rtos/RTOSStudio';
import { BoardManager } from '../boards/BoardManager';
import { LibraryManager } from '../libraries/LibraryManager';
import { ExtensionManager } from '../extensions/ExtensionManager';
import { DeviceView } from '../boards/DeviceView';
import { AccountsView } from '../accounts/AccountsView';

export const SideBar: React.FC = () => {
  const { activeView, sidebarVisible } = useAppStore();

  if (!sidebarVisible) return null;

  const renderContent = () => {
    switch (activeView) {
      case 'explorer':
        return <Explorer />;
      case 'search':
        return <SearchView />;
      case 'git':
        return <GitView />;
      case 'rtos':
        return <RTOSStudio />;
      case 'boards':
        return <BoardManager />;
      case 'libraries':
        return <LibraryManager />;
      case 'extensions':
        return <ExtensionManager />;
      case 'devices':
      case 'debug':
        return <DeviceView />;
      case 'accounts':
        return <AccountsView />;
      default:
        return <Explorer />;
    }
  };

  return (
    <div
      className="sidebar-surface"
      data-active-view={activeView}
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-sidebar)',
        borderRight: '1px solid var(--border-primary)',
        overflowY: 'auto',
        userSelect: 'none',
      }}
    >
      <div className="sidebar-content">{renderContent()}</div>
    </div>
  );
};
