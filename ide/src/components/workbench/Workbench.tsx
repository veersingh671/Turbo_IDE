import React, { useRef, useState } from 'react';
import {
  PanelGroup,
  Panel,
  PanelResizeHandle,
  ImperativePanelHandle,
} from 'react-resizable-panels';
import { ChevronLeft, ChevronRight, GripVertical } from 'lucide-react';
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
  const {
    sidebarVisible,
    setSidebarVisible,
    bottomPanelVisible,
    bottomPanelMaximized,
  } = useAppStore();
  const showEditor = !(bottomPanelVisible && bottomPanelMaximized);
  const sidebarPanelRef = useRef<ImperativePanelHandle | null>(null);
  const [sidebarSize, setSidebarSize] = useState<number>(22);

  const stepSidebarSmaller = () => {
    const panel = sidebarPanelRef.current;
    if (!panel) return;
    const current = panel.getSize();
    if (current > 26) {
      panel.resize(22);
    } else if (current > 14.5) {
      panel.resize(12);
    } else {
      setSidebarSize(16);
      setSidebarVisible(false);
    }
  };

  const stepSidebarLarger = () => {
    const panel = sidebarPanelRef.current;
    if (!panel) return;
    const current = panel.getSize();
    if (current < 16) {
      panel.resize(22);
    } else if (current < 28) {
      panel.resize(30);
    } else {
      panel.resize(Math.min(46, current + 8));
    }
  };

  const stopResizePropagation = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div className="workbench-shell">
      <TitleBar />

      <div className="workbench-main">
        <ActivityBar />

        <PanelGroup direction="horizontal" style={{ flex: 1, minWidth: 0, position: 'relative' }}>
          {!sidebarVisible && (
            <button
              type="button"
              className="sidebar-restore-tab"
              title="Expand Sidebar (Ctrl+B)"
              aria-label="Expand Sidebar"
              onClick={() => setSidebarVisible(true)}
            >
              <ChevronRight size={13} />
            </button>
          )}

          {sidebarVisible && (
            <>
              <Panel
                ref={sidebarPanelRef}
                id="workbench-sidebar"
                order={1}
                defaultSize={sidebarSize}
                minSize={10}
                maxSize={48}
                onResize={(size) => setSidebarSize(Math.round(size))}
              >
                <SideBar />
              </Panel>
              <PanelResizeHandle
                className="workbench-resize-col"
                onDoubleClick={() => sidebarPanelRef.current?.resize(22)}
              >
                <div
                  className="sidebar-resize-pill"
                  title="Drag to resize sidebar · Double-click to reset width"
                >
                  <button
                    type="button"
                    className="sidebar-resize-arrow"
                    title="Minimize / Narrow Sidebar"
                    aria-label="Minimize / Narrow Sidebar"
                    onPointerDown={stopResizePropagation}
                    onMouseDown={stopResizePropagation}
                    onClick={stepSidebarSmaller}
                  >
                    <ChevronLeft size={12} />
                  </button>
                  <span className="sidebar-resize-grip" aria-hidden="true">
                    <GripVertical size={11} />
                  </span>
                  <button
                    type="button"
                    className="sidebar-resize-arrow"
                    title="Widen Sidebar"
                    aria-label="Widen Sidebar"
                    onPointerDown={stopResizePropagation}
                    onMouseDown={stopResizePropagation}
                    onClick={stepSidebarLarger}
                  >
                    <ChevronRight size={12} />
                  </button>
                </div>
              </PanelResizeHandle>
            </>
          )}

          <Panel id="workbench-content" order={2} minSize={35}>
            <PanelGroup direction="vertical">
              {showEditor && (
                <Panel id="workbench-editor" order={1} minSize={25}>
                  <EditorArea />
                </Panel>
              )}

              {bottomPanelVisible && (
                <>
                  {showEditor && <PanelResizeHandle className="workbench-resize-row" />}
                  <Panel
                    id="workbench-bottom"
                    order={2}
                    defaultSize={showEditor ? 38 : 100}
                    minSize={15}
                    maxSize={showEditor ? 75 : 100}
                  >
                    <BottomPanel />
                  </Panel>
                </>
              )}
            </PanelGroup>
          </Panel>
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
