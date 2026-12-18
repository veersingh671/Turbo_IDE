import React, { Suspense, lazy } from 'react';
import { useAppStore } from '../../stores/appStore';
import { Explorer } from '../explorer/Explorer';

const SearchView = lazy(() => import('../explorer/SearchView').then((m) => ({ default: m.SearchView })));
const GitView = lazy(() => import('../explorer/GitView').then((m) => ({ default: m.GitView })));
const RTOSStudio = lazy(() => import('../rtos/RTOSStudio').then((m) => ({ default: m.RTOSStudio })));
const BoardManager = lazy(() => import('../boards/BoardManager').then((m) => ({ default: m.BoardManager })));
const LibraryManager = lazy(() => import('../libraries/LibraryManager').then((m) => ({ default: m.LibraryManager })));
const ExtensionManager = lazy(() => import('../extensions/ExtensionManager').then((m) => ({ default: m.ExtensionManager })));
const DeviceView = lazy(() => import('../boards/DeviceView').then((m) => ({ default: m.DeviceView })));
const DebugView = lazy(() => import('../boards/DebugView').then((m) => ({ default: m.DebugView })));
const AccountsView = lazy(() => import('../accounts/AccountsView').then((m) => ({ default: m.AccountsView })));

export const SideBar: React.FC = () => {
  const activeView = useAppStore((s) => s.activeView);
  const sidebarVisible = useAppStore((s) => s.sidebarVisible);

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
      <div className="sidebar-content">
        <Suspense
          fallback={
            <div style={{ padding: '14px', color: 'var(--text-muted)', fontSize: '12px' }}>
              Loading panel...
            </div>
          }
        >
          {renderContent()}
        </Suspense>
      </div>
    </aside>
  );
};
