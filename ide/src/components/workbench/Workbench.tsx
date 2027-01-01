import React, { Suspense, lazy, useRef, useState } from 'react';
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
import { ToastContainer } from '../notifications/ToastContainer';

const CommandPalette = lazy(() => import('../menus/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const NewProjectDialog = lazy(() => import('../dialogs/NewProjectDialog').then((m) => ({ default: m.NewProjectDialog })));
const AboutDialog = lazy(() => import('../dialogs/AboutDialog').then((m) => ({ default: m.AboutDialog })));
const SettingsModal = lazy(() => import('../dialogs/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const GitHubConnectDialog = lazy(() => import('../dialogs/GitHubConnectDialog').then((m) => ({ default: m.GitHubConnectDialog })));
const InoConverterDialog = lazy(() => import('../dialogs/InoConverterDialog').then((m) => ({ default: m.InoConverterDialog })));
const ConfigureUploadDialog = lazy(() => import('../dialogs/ConfigureUploadDialog').then((m) => ({ default: m.ConfigureUploadDialog })));
const EnvironmentSetupDialog = lazy(() => import('../dialogs/EnvironmentSetupDialog').then((m) => ({ default: m.EnvironmentSetupDialog })));
const CloseConfirmDialog = lazy(() => import('../dialogs/CloseConfirmDialog').then((m) => ({ default: m.CloseConfirmDialog })));

export const Workbench: React.FC = () => {
  const sidebarVisible = useAppStore((s) => s.sidebarVisible);
  const setSidebarVisible = useAppStore((s) => s.setSidebarVisible);
  const bottomPanelVisible = useAppStore((s) => s.bottomPanelVisible);
  const bottomPanelMaximized = useAppStore((s) => s.bottomPanelMaximized);
  const commandPaletteOpen = useAppStore((s) => s.commandPaletteOpen);
  const newProjectModalOpen = useAppStore((s) => s.newProjectModalOpen);
  const aboutModalOpen = useAppStore((s) => s.aboutModalOpen);
  const settingsModalOpen = useAppStore((s) => s.settingsModalOpen);
  const gitModalOpen = useAppStore((s) => s.gitModalOpen);
  const inoConverterModalOpen = useAppStore((s) => s.inoConverterModalOpen);
  const configureUploadModalOpen = useAppStore((s) => s.configureUploadModalOpen);
  const setupModalOpen = useAppStore((s) => s.setupModalOpen);
  const closeConfirmModalOpen = useAppStore((s) => s.closeConfirmModalOpen);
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

      <ToastContainer />
      <Suspense fallback={null}>
        {commandPaletteOpen && <CommandPalette />}
        {newProjectModalOpen && <NewProjectDialog />}
        {aboutModalOpen && <AboutDialog />}
        {settingsModalOpen && <SettingsModal />}
        {gitModalOpen && <GitHubConnectDialog />}
        {inoConverterModalOpen && <InoConverterDialog />}
        {configureUploadModalOpen && <ConfigureUploadDialog />}
        {setupModalOpen && <EnvironmentSetupDialog />}
        {closeConfirmModalOpen && <CloseConfirmDialog />}
      </Suspense>
    </div>
  );
};
