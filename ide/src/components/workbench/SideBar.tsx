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
import { DebugView } from '../boards/DebugView';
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
      case 'debug':
        return <DebugView />;
      case 'rtos':
        return <RTOSStudio />;
      case 'boards':
        return <BoardManager />;
      case 'libraries':
        return <LibraryManager />;
      case 'extensions':
        return <ExtensionManager />;
      case 'devices':
        return <DeviceView />;
      case 'accounts':
        return <AccountsView />;
      default:
        return <Explorer />;
    }
  };

  return (
    <aside
      className="sidebar-surface"
      data-active-view={activeView}
      aria-label="Primary Side Bar"
    >
      <div className="sidebar-content">{renderContent()}</div>
    </aside>
  );
};
