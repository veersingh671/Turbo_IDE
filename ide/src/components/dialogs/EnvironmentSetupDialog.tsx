import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Usb,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore } from '../../stores/appStore';
import { useToolchainStore } from '../../stores/toolchainStore';
import { useDeviceStore } from '../../stores/deviceStore';
import { useProjectStore } from '../../stores/projectStore';
import { notificationService } from '../../services/notificationService';
import { Button } from '../common/Button';

export const EnvironmentSetupDialog: React.FC = () => {
  const setupModalOpen = useAppStore((s) => s.setupModalOpen);
  const setSetupModalOpen = useAppStore((s) => s.setSetupModalOpen);
  const boardConfig = useProjectStore((s) => s.boardConfig);
  const scanPorts = useDeviceStore((s) => s.scanPorts);

  const {
    toolchainStatus,
    checkingToolchain,
    installingToolchain,
    usbDevices,
    missingDrivers,
    scanningUsb,
    installingDriverId,
    setupLogs,
    setupError,
    checkToolchain,
    installToolchain,
    scanUsbHardware,
    installUsbDriver,
    clearLogs,
    markStartupPromptHandled,
  } = useToolchainStore();

  const logBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!setupModalOpen) return;
    void Promise.all([checkToolchain(), scanUsbHardware()]);
  }, [setupModalOpen, checkToolchain, scanUsbHardware]);

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [setupLogs]);

  if (!setupModalOpen) return null;

  const isBusy = installingToolchain || Boolean(installingDriverId);

  const handleClose = () => {
    markStartupPromptHandled();
    setSetupModalOpen(false);
  };

  const handleInstallToolchain = async () => {
    clearLogs();
    const res = await installToolchain();
    if (res.success) {
      notificationService.success('Compiler toolchain and PlatformIO Core installed!');
      await scanPorts();
    } else {
      notificationService.error(res.error || 'Could not install compiler toolchain.');
    }
  };

  const handleInstallDriver = async (driverId: string, driverName: string) => {
    clearLogs();
    const res = await installUsbDriver(driverId);
    if (res.success) {
      notificationService.success(`${driverName} installed!`);
      await scanPorts();
    } else {
      notificationService.error(res.error || `Could not install ${driverName}.`);
    }
  };

  const targetLabel = toolchainStatus?.targetPlatform || boardConfig.platform || 'espressif32';
  const needsToolchain = Boolean(
    toolchainStatus && (!toolchainStatus.ready || toolchainStatus.frameworkInstalled === false)
  );

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
      }}
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-label="Compiler Toolchain and USB Driver Setup"
        className="animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(620px, calc(100vw - 28px))',
          maxHeight: 'calc(100vh - 36px)',
          backgroundColor: 'var(--bg-sidebar)',
          border: '1px solid var(--border-primary)',
          borderRadius: '10px',
          boxShadow: '0 22px 64px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Wrench size={16} color="var(--accent-primary)" />
            <span style={{ fontSize: '14px', fontWeight: 600 }}>
              Environment, Compiler &amp; Board Driver Setup
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Button
              size="sm"
              variant="ghost"
              disabled={isBusy || checkingToolchain || scanningUsb}
              icon={<RefreshCw size={12} className={checkingToolchain || scanningUsb ? 'animate-spin' : ''} />}
              onClick={() => void Promise.all([checkToolchain(), scanUsbHardware(), scanPorts()])}
            >
              Recheck
            </Button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close setup dialog"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div style={{ padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Compiler & PlatformIO Section */}
          <section className="settings-card" style={{ gap: '10px' }}>
            <div className="settings-card-header">
              <div className="settings-card-title">
                <Cpu size={15} color="var(--accent-primary)" />
                <span>Firmware Compiler &amp; PlatformIO Core</span>
              </div>
              <span className="settings-badge">
                Target: {targetLabel}
              </span>
            </div>

            {toolchainStatus ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Python Runtime</span>
                  <span style={{ color: toolchainStatus.pythonInstalled ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
                    {toolchainStatus.pythonInstalled
                      ? toolchainStatus.bundledPythonAvailable && toolchainStatus.pythonPath?.includes('runtime')
                        ? 'Bundled Ready'
                        : 'Installed'
                      : 'Not Found'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>PlatformIO Core (pio)</span>
                  <span style={{ color: toolchainStatus.pioInstalled ? 'var(--success)' : 'var(--error)', fontWeight: 600 }}>
                    {toolchainStatus.pioInstalled ? 'Installed' : 'Missing'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Serial Monitor Helper (pyserial)</span>
                  <span style={{ color: toolchainStatus.pyserialInstalled ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
                    {toolchainStatus.pyserialInstalled ? 'Ready' : 'Missing'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Board Platform &amp; Compiler ({targetLabel})</span>
                  <span
                    style={{
                      color:
                        toolchainStatus.compilerInstalled && toolchainStatus.frameworkInstalled !== false
                          ? 'var(--success)'
                          : 'var(--error)',
                      fontWeight: 600,
                    }}
                  >
                    {toolchainStatus.compilerInstalled && toolchainStatus.frameworkInstalled !== false
                      ? 'Ready'
                      : 'Missing'}
                  </span>
                </div>
                {targetLabel === 'espressif32' && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Pre-warmed Fast Build Cache</span>
                    <span style={{ color: toolchainStatus.turboCacheWarmed ? 'var(--success)' : 'var(--warning)', fontWeight: 600 }}>
                      {toolchainStatus.turboCacheWarmed ? 'Cached' : 'Will seed during setup'}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Checking installed compilers and PlatformIO toolchain...
              </div>
            )}

            {needsToolchain && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  flexWrap: 'wrap',
                  paddingTop: '6px',
                  borderTop: '1px solid var(--border-secondary)',
                }}
              >
                <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', flex: '1 1 240px' }}>
                  Missing compiler binaries are needed before compiling or uploading firmware. Confirm to download and configure them automatically.
                </span>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={isBusy}
                  loading={installingToolchain}
                  icon={<Download size={13} />}
                  onClick={() => void handleInstallToolchain()}
                >
                  {installingToolchain ? 'Installing...' : 'Confirm & Install Toolchain'}
                </Button>
              </div>
            )}

            {toolchainStatus?.ready && toolchainStatus?.frameworkInstalled !== false && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11.5px', color: 'var(--success)' }}>
                <CheckCircle2 size={14} />
                <span>Compiler, framework packages, and PlatformIO binaries are installed and ready.</span>
              </div>
            )}
          </section>

          {/* USB Board & Drivers Section */}
          <section className="settings-card" style={{ gap: '10px' }}>
            <div className="settings-card-header">
              <div className="settings-card-title">
                <Usb size={15} color="var(--accent-primary)" />
                <span>Connected Boards &amp; USB Drivers</span>
              </div>
              <span className="settings-badge">
                {missingDrivers.length > 0 ? `${missingDrivers.length} Driver Needed` : `${usbDevices.length} Detected`}
              </span>
            </div>

            {missingDrivers.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {missingDrivers.map((drv) => {
                  const isInstallingThis = installingDriverId === drv.driverId;
                  return (
                    <div
                      key={`${drv.driverId}-${drv.instanceId}`}
                      style={{
                        padding: '10px',
                        borderRadius: '6px',
                        border: '1px solid color-mix(in srgb, var(--warning) 45%, transparent)',
                        background: 'color-mix(in srgb, var(--warning) 10%, var(--bg-main))',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <AlertTriangle size={14} color="var(--warning)" />
                          <strong style={{ fontSize: '12px', color: 'var(--text-primary)' }}>{drv.driverName}</strong>
                        </div>
                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontFamily: 'var(--font-code)' }}>
                          {drv.hardwareId} · Code {drv.errorCode || 28}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                        Detected USB hardware (<strong>{drv.chipFamily}</strong>) without an active serial driver.
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={isBusy}
                          loading={isInstallingThis}
                          icon={<Download size={12} />}
                          onClick={() => void handleInstallDriver(drv.driverId, drv.driverName)}
                        >
                          {isInstallingThis ? 'Installing Driver...' : 'Confirm & Install Driver'}
                        </Button>
                        {drv.manualUrl && (
                          <button
                            type="button"
                            onClick={() => window.open(drv.manualUrl, '_blank')}
                            style={{ fontSize: '11px', color: 'var(--accent-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <ExternalLink size={11} /> Vendor Page
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : usbDevices.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {usbDevices.map((dev) => (
                  <div
                    key={dev.instanceId || `${dev.hardwareId}-${dev.name}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      fontSize: '11.5px',
                      padding: '6px 8px',
                      backgroundColor: 'var(--bg-main)',
                      borderRadius: '5px',
                      border: '1px solid var(--border-secondary)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ color: 'var(--text-primary)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {dev.name}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {dev.chipFamily} · {dev.hardwareId}
                      </div>
                    </div>
                    <span style={{ color: 'var(--success)', fontWeight: 600, flexShrink: 0 }}>
                      {dev.comPort || 'Driver OK'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                No ESP32 or microcontroller USB boards detected right now. Plug in a board via a data USB cable and click Recheck.
              </div>
            )}
          </section>

          {setupError && (
            <div
              role="alert"
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                border: '1px solid color-mix(in srgb, var(--error) 45%, transparent)',
                backgroundColor: 'color-mix(in srgb, var(--error) 10%, var(--bg-main))',
                color: 'var(--error)',
                fontSize: '11.5px',
              }}
            >
              {setupError}
            </div>
          )}

          {(setupLogs || isBusy) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                {isBusy && <Loader2 size={12} className="animate-spin" />}
                <span>INSTALLATION OUTPUT</span>
              </div>
              <div
                ref={logBoxRef}
                style={{
                  maxHeight: '140px',
                  minHeight: '72px',
                  overflowY: 'auto',
                  padding: '8px 10px',
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-secondary)',
                  borderRadius: '6px',
                  fontFamily: 'var(--font-code)',
                  fontSize: '11px',
                  lineHeight: 1.45,
                  color: 'var(--text-secondary)',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {setupLogs || 'Preparing installer...'}
              </div>
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '10px 16px',
            borderTop: '1px solid var(--border-secondary)',
            backgroundColor: 'var(--bg-main)',
          }}
        >
          <Button size="sm" variant="secondary" disabled={isBusy} onClick={handleClose}>
            {isBusy ? 'Installing...' : 'Close'}
          </Button>
        </div>
      </div>
    </div>
  );
};
