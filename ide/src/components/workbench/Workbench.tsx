import React from 'react';
import { PanelGroup, Panel, PanelResizeHandle } from 'react-resizable-panels';
import { TitleBar } from './TitleBar';
import { ActivityBar } from './ActivityBar';
import { SideBar } from './SideBar';
import { EditorArea } from './EditorArea';
import { BottomPanel } from './BottomPanel';
import { HardwareRail } from './HardwareRail';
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
  const { sidebarVisible, bottomPanelVisible, hardwareHudVisible } = useAppStore();

  return (
    <div className="workbench-shell">
      <TitleBar />

      <div className="workbench-main">
        <ActivityBar />

        <PanelGroup direction="horizontal" style={{ flex: 1, minWidth: 0 }}>
          {sidebarVisible && (
            <>
              <Panel defaultSize={22} minSize={16} maxSize={38}>
                <SideBar />
              </Panel>
              <PanelResizeHandle className="workbench-resize-col" />
            </>
          )}

          <Panel minSize={32}>
            <PanelGroup direction="vertical">
              <Panel minSize={25}>
                <EditorArea />
              </Panel>

              {bottomPanelVisible && (
                <>
                  <PanelResizeHandle className="workbench-resize-row" />
                  <Panel defaultSize={34} minSize={15} maxSize={70}>
                    <BottomPanel />
                  </Panel>
                </>
              )}
            </PanelGroup>
          </Panel>

          {hardwareHudVisible && (
            <>
              <PanelResizeHandle className="workbench-resize-col hud-resize-handle" />
              <Panel defaultSize={21} minSize={16} maxSize={32} className="hardware-hud-panel">
                <HardwareRail />
              </Panel>
            </>
          )}
        </PanelGroup>
      </div>

      <StatusBar />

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
