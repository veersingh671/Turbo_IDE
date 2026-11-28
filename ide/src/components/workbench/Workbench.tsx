import React from 'react';
import { PanelGroup, Panel, PanelResizeHandle } from 'react-resizable-panels';
import { TitleBar } from './TitleBar';
import { ActivityBar } from './ActivityBar';
import { SideBar } from './SideBar';
import { EditorArea } from './EditorArea';
import { BottomPanel } from './BottomPanel';
import { StatusBar } from './StatusBar';
import { useAppStore } from '../../stores/appStore';
import { CommandPalette } from '../menus/CommandPalette';
import { ToastContainer } from '../notifications/ToastContainer';
import { NewProjectDialog } from '../dialogs/NewProjectDialog';
import { AboutDialog } from '../dialogs/AboutDialog';
import { SettingsModal } from '../dialogs/SettingsModal';
import { GitHubConnectDialog } from '../dialogs/GitHubConnectDialog';
import { InoConverterDialog } from '../dialogs/InoConverterDialog';

export const Workbench: React.FC = () => {
  const { sidebarVisible, bottomPanelVisible } = useAppStore();

  return (
    <div
      className="workbench-shell"
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        backgroundColor: 'var(--bg-main)',
        overflow: 'hidden',
      }}
    >
      {/* 1. Title Bar */}
      <TitleBar />

      {/* 2. Main Workbench Area */}
      <div className="workbench-main" style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {/* Activity Bar (fixed 48px) */}
        <ActivityBar />

        {/* Resizable Sidebar & Editor/Panel Area */}
        <PanelGroup direction="horizontal" style={{ flex: 1, minWidth: 0 }}>
          {sidebarVisible && (
            <>
              <Panel defaultSize={20} minSize={15} maxSize={35}>
                <SideBar />
              </Panel>
              <PanelResizeHandle
                style={{
                  width: '2px',
                  backgroundColor: 'var(--border-secondary)',
                  cursor: 'col-resize',
                  transition: 'background-color 150ms ease',
                }}
              />
            </>
          )}

          {/* Central Area: Editor (top) and Bottom Panel (bottom) */}
          <Panel minSize={30}>
            <PanelGroup direction="vertical">
              {/* Editor Tabs & Monaco Editor */}
              <Panel minSize={25}>
                <EditorArea />
              </Panel>

              {/* Bottom Multi-Tab Panel */}
              {bottomPanelVisible && (
                <>
                  <PanelResizeHandle
                    style={{
                      height: '2px',
                      backgroundColor: 'var(--border-secondary)',
                      cursor: 'row-resize',
                      transition: 'background-color 150ms ease',
                    }}
                  />
                  <Panel defaultSize={35} minSize={15} maxSize={70}>
                    <BottomPanel />
                  </Panel>
                </>
              )}
            </PanelGroup>
          </Panel>
        </PanelGroup>
      </div>

      {/* 3. Status Bar */}
      <StatusBar />

      {/* Modals & Overlays */}
      <CommandPalette />
      <ToastContainer />
      <NewProjectDialog />
      <AboutDialog />
      <SettingsModal />
      <GitHubConnectDialog />
      <InoConverterDialog />
    </div>
  );
};
