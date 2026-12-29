import React, { Suspense, lazy } from 'react';
import { useWorkbench } from '../hooks/useWorkbench';
import { useTheme } from '../hooks/useTheme';
import { useProjectStore } from '../stores/projectStore';
import { useEditorStore } from '../stores/editorStore';
import { useDeviceStore } from '../stores/deviceStore';
import { usePanelStore } from '../stores/panelStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useAppStore } from '../stores/appStore';
import { useToolchainStore } from '../stores/toolchainStore';
import { platformioService } from '../services/platformioService';
import { notificationService } from '../services/notificationService';
import { StartupScreen } from '../components/startup/StartupScreen';

const Workbench = lazy(() =>
  import('../components/workbench/Workbench').then((m) => ({ default: m.Workbench }))
);

const NightLightOverlay: React.FC = () => {
  const enabled = useSettingsStore((s) => s.nightLightEnabled);
  const intensity = useSettingsStore((s) => s.nightLightIntensity);

  if (!enabled || intensity <= 0) return null;

  const t = Math.max(0, Math.min(1, intensity / 100));
  const g = Math.round(255 - t * 82);
  const b = Math.round(255 - t * 175);

  return (
    <div
      className="night-light-overlay"
      aria-hidden="true"
      style={{
        backgroundColor: `rgb(255, ${g}, ${b})`,
      }}
    />
  );
};

export const App: React.FC = () => {
  const [isStarting, setIsStarting] = React.useState(true);
  // Mount global keyboard shortcuts and theme sync
  useWorkbench();
  useTheme();

  React.useEffect(() => {
    let cancelled = false;
    const {
      defaultBaudRate,
      defaultLineEnding,
      defaultUploadSpeed,
      serialAutoScrollDefault,
    } = useSettingsStore.getState();
    const device = useDeviceStore.getState();
    if (!device.connection.isConnected) {
      if (defaultBaudRate && device.connection.baudRate !== defaultBaudRate) {
        device.setBaudRate(defaultBaudRate);
      }
      if (defaultLineEnding && device.connection.lineEnding !== defaultLineEnding) {
        device.setLineEnding(defaultLineEnding);
      }
    }
    device.setAutoScroll(serialAutoScrollDefault);
    const project = useProjectStore.getState();
    if (defaultUploadSpeed && project.boardConfig.uploadSpeed !== defaultUploadSpeed) {
      project.setBoardConfig({ uploadSpeed: defaultUploadSpeed });
    }

    const syncPromise = useProjectStore.getState().syncWorkspaceFromBackend();
    const minPaint = new Promise((resolve) => window.setTimeout(resolve, 350));
    Promise.allSettled([syncPromise, minPaint]).then(() => {
      if (cancelled) return;
      setIsStarting(false);

      const toolchain = useToolchainStore.getState();
      void Promise.all([toolchain.checkToolchain(), toolchain.scanUsbHardware()]).then(
        ([tcStatus, usbScan]) => {
          if (cancelled) return;
          const hasMissingDriver = usbScan.missingDrivers.length > 0;
          const needsToolchainSetup = Boolean(
            tcStatus && (!tcStatus.ready || tcStatus.frameworkInstalled === false)
          );
          if (needsToolchainSetup || hasMissingDriver) {
            if (hasMissingDriver) {
              const key = usbScan.missingDrivers
                .map((d) => `${d.driverId}:${d.hardwareId}`)
                .sort()
                .join('|');
              toolchain.setLastPromptedDriverKey(key);
            }
            if (!toolchain.startupPromptHandled) {
              useAppStore.getState().setSetupModalOpen(true);
            }
          }
        }
      );
    });
    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled) setIsStarting(false);
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
    };
  }, []);

  // Keep serial streaming active globally so switching between Monitor, Plotter, and Build never drops data.
  React.useEffect(() => {
    const unsubData = platformioService.onSerialData?.((chunk) => {
      usePanelStore.getState().ingestSerialChunk(chunk);
    });
    const unsubStatus = platformioService.onSerialStatus?.((status) => {
      if (status?.disconnected) {
        usePanelStore.getState().flushSerialBuffer();
        const activePort = useDeviceStore.getState().connection.port;
        const disconnectedPort = status?.port || activePort;
        useDeviceStore.getState().markDisconnected(disconnectedPort);
        notificationService.info(
          disconnectedPort ? `Serial port ${disconnectedPort} disconnected` : 'Serial port disconnected'
        );
      }
    });
    const unsubError = platformioService.onSerialError?.((err) => {
      notificationService.error(`Serial Error: ${err}`);
    });
    return () => {
      unsubData?.();
      unsubStatus?.();
      unsubError?.();
    };
  }, []);

  // Keep board discovery available across the workbench without overlapping or stalling the UI.
  React.useEffect(() => {
    const scanPorts = useDeviceStore.getState().scanPorts;
    let disposed = false;
    let isScanning = false;
    let previousUsbPorts: Set<string> | null = null;
    let usbPollTick = 0;

    const isBluetoothPort = (port: { description?: string; manufacturer?: string }) => {
      const text = `${port.description || ''} ${port.manufacturer || ''}`.toLowerCase();
      return text.includes('bluetooth') || text.includes('bthmodem');
    };

    const inspectMissingUsbDrivers = async () => {
      const toolchain = useToolchainStore.getState();
      if (toolchain.installingDriverId || useAppStore.getState().setupModalOpen) return;
      const scan = await toolchain.scanUsbHardware();
      if (disposed || scan.missingDrivers.length === 0) return;

      const key = scan.missingDrivers
        .map((d) => `${d.driverId}:${d.hardwareId}`)
        .sort()
        .join('|');
      if (key && key !== useToolchainStore.getState().lastPromptedDriverKey) {
        toolchain.setLastPromptedDriverKey(key);
        const first = scan.missingDrivers[0];
        notificationService.warning(
          `${first.chipFamily} detected (${first.hardwareId}) without a USB serial driver. Confirm installation in Setup.`
        );
        useAppStore.getState().setSetupModalOpen(true);
      }
    };

    const syncPorts = async () => {
      if (disposed || isScanning || document.hidden) return;
      const buildStatus = useProjectStore.getState().buildProgress.status;
      if (buildStatus === 'building' || buildStatus === 'uploading') return;

      isScanning = true;
      try {
        const ports = await scanPorts();
        if (disposed) return;

        const usbPorts = ports.filter((port) => !isBluetoothPort(port)).map((port) => port.port);
        const device = useDeviceStore.getState();
        const project = useProjectStore.getState();

        // Detect ports that just connected or re-plugged while the IDE is running.
        if (previousUsbPorts !== null) {
          const newlyConnected = usbPorts.filter((portName) => !previousUsbPorts!.has(portName));
          previousUsbPorts = new Set(usbPorts);

          if (newlyConnected.length > 0) {
            const pendingPort = device.pendingReconnect?.port;
            const reconnectCandidate =
              (pendingPort && newlyConnected.includes(pendingPort) ? pendingPort : '') ||
              newlyConnected.find((p) => Boolean(project.getRememberedBoardForPort(p))) ||
              newlyConnected[0];

            if (reconnectCandidate) {
              if (!device.connection.isConnected) {
                device.setPort(reconnectCandidate);
              }
              const restored = project.restoreBoardForPort(reconnectCandidate);
              if (!restored && project.boardConfig.port !== reconnectCandidate) {
                project.setBoardConfig({ port: reconnectCandidate });
              }

              if (
                pendingPort &&
                pendingPort === reconnectCandidate &&
                !device.connection.isConnected &&
                device.pendingReconnect
              ) {
                const reconnectRes = await device.connect(
                  reconnectCandidate,
                  device.pendingReconnect.baudRate
                );
                if (reconnectRes.success) {
                  notificationService.success(
                    restored
                      ? `Reconnected ${reconnectCandidate} · Selected ${restored.board}`
                      : `Reconnected Serial Monitor on ${reconnectCandidate}`
                  );
                }
              } else if (restored) {
                notificationService.info(
                  `Detected ${reconnectCandidate} · Auto-selected ${restored.board}`
                );
              }
            }
          }
        } else {
          // Initial boot snapshot: keep "No board selected" on fresh launch, only track USB port if found.
          previousUsbPorts = new Set(usbPorts);
          const selected = device.connection.port || usbPorts[0];
          if (selected && project.boardConfig.port !== selected) {
            project.setBoardConfig({ port: selected });
          }
        }

        usbPollTick += 1;
        // Avoid spawning PowerShell PnP scans frequently when idle; only check every ~30s when no USB COM port is active or a missing driver was seen.
        const hasMissing = useToolchainStore.getState().missingDrivers.length > 0;
        if (usbPollTick % 10 === 0 && (usbPorts.length === 0 || hasMissing)) {
          await inspectMissingUsbDrivers();
        }
      } finally {
        isScanning = false;
      }
    };

    void syncPorts();
    const interval = window.setInterval(() => { void syncPorts(); }, 3000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, []);

  React.useEffect(() => {
    const unsubscribe = window.ideBackend?.onCliOpenTarget?.((target) => {
      if (target.isDirectory) {
        const name = target.path.split(/[/\\]/).pop() || 'Project';
        const project = useProjectStore.getState();
        project.setProjectPath(target.path, name);
      } else {
        const editor = useEditorStore.getState();
        editor.openFileFromDisk(target.path);
      }
    });
    return unsubscribe;
  }, []);

  React.useEffect(() => {
    const ide = (window as any).ideBackend;
    if (!ide?.onWindowCloseRequested) return;
    return ide.onWindowCloseRequested(() => {
      const editor = useEditorStore.getState();
      const dirtyFiles = editor.openFiles.filter((f) => f.isDirty);
      if (dirtyFiles.length === 0) {
        ide.confirmWindowClose?.();
        return;
      }
      ide.windowCloseAck?.();
      editor.clearAllAutoSaveTimers();
      useAppStore.getState().setCloseConfirmModalOpen(true);
    });
  }, []);

  return (
    <>
      {isStarting ? (
        <StartupScreen />
      ) : (
        <Suspense fallback={<StartupScreen />}>
          <Workbench />
        </Suspense>
      )}
      <NightLightOverlay />
    </>
  );
};
