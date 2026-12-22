import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { RefreshCw, CheckCircle2, AlertTriangle, Download } from 'lucide-react';
import { useDeviceStore } from '../../stores/deviceStore';
import { useProjectStore } from '../../stores/projectStore';
import { useAppStore } from '../../stores/appStore';
import { useToolchainStore } from '../../stores/toolchainStore';
import { notificationService } from '../../services/notificationService';
import { SidebarViewHeader } from '../common/SidebarViewHeader';

export const DeviceView: React.FC = () => {
  const { availablePorts, connection, isConnecting, scanPorts, connect } = useDeviceStore(
    useShallow((s) => ({
      availablePorts: s.availablePorts,
      connection: s.connection,
      isConnecting: s.isConnecting,
      scanPorts: s.scanPorts,
      connect: s.connect,
    }))
  );
  const { boardConfig, selectPortWithBoardRestore } = useProjectStore(
    useShallow((s) => ({
      boardConfig: s.boardConfig,
      selectPortWithBoardRestore: s.selectPortWithBoardRestore,
    }))
  );
  const setSetupModalOpen = useAppStore((s) => s.setSetupModalOpen);
  const { missingDrivers, installingDriverId, scanUsbHardware, installUsbDriver } = useToolchainStore(
    useShallow((s) => ({
      missingDrivers: s.missingDrivers,
      installingDriverId: s.installingDriverId,
      scanUsbHardware: s.scanUsbHardware,
      installUsbDriver: s.installUsbDriver,
    }))
  );

  const handleSelectPort = async (port: string) => {
    if (isConnecting) return;
    if (connection.isConnected && connection.port === port) return;
    const { restoredBoard } = selectPortWithBoardRestore(port);
    const result = await connect(port, connection.baudRate);
    if (result.success) {
      notificationService.success(
        restoredBoard
          ? `Connected to ${port} · Selected ${restoredBoard}`
          : `Connected to device on ${port}`
      );
    } else {
      notificationService.error(result.error || `Could not connect to ${port}`);
    }
  };

  return (
    <div className="sidebar-panel-shell">
      <SidebarViewHeader
        title="CONNECTED DEVICES"
        badge={availablePorts.length}
        actions={
          <button
            type="button"
            className="sidebar-icon-action"
            onClick={() => void Promise.all([scanPorts(), scanUsbHardware()])}
            title="Rescan Serial Ports & USB Hardware"
          >
            <RefreshCw size={13} />
          </button>
        }
      />

      <div className="sidebar-panel-scroll" style={{ padding: '12px', gap: '12px' }}>
      {missingDrivers.length > 0 && (
        <div
          style={{
            padding: '10px',
            borderRadius: 'var(--radius-small)',
            border: '1px solid color-mix(in srgb, var(--warning) 45%, transparent)',
            backgroundColor: 'color-mix(in srgb, var(--warning) 10%, var(--bg-main))',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
            <AlertTriangle size={14} color="var(--warning)" />
            <span>USB Board Driver Needed</span>
          </div>
          {missingDrivers.map((drv) => (
            <div key={`${drv.driverId}-${drv.instanceId}`} style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '11px', color: 'var(--text-secondary)' }}>
              <span>
                <strong>{drv.chipFamily}</strong> ({drv.hardwareId}) detected without a COM port driver.
              </span>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={Boolean(installingDriverId)}
                  onClick={async () => {
                    const res = await installUsbDriver(drv.driverId);
                    if (res.success) {
                      notificationService.success(`${drv.driverName} installed!`);
                      await scanPorts();
                    } else {
                      setSetupModalOpen(true);
                      notificationService.error(res.error || 'Could not install driver');
                    }
                  }}
                  style={{
                    height: '25px',
                    padding: '0 8px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--on-accent, #ffffff)',
                    fontSize: '11px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Download size={11} />
                  {installingDriverId === drv.driverId ? 'Installing...' : 'Install Driver'}
                </button>
                <button
                  type="button"
                  onClick={() => setSetupModalOpen(true)}
                  style={{
                    height: '25px',
                    padding: '0 8px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-primary)',
                    backgroundColor: 'var(--bg-sidebar)',
                    color: 'var(--text-secondary)',
                    fontSize: '11px',
                  }}
                >
                  Setup
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {availablePorts.map((p) => {
          const isTarget = boardConfig.port === p.port;
          return (
            <div
              key={p.port}
              onClick={() => handleSelectPort(p.port)}
              aria-disabled={isConnecting}
              style={{
                padding: '10px',
                backgroundColor: isTarget
                  ? 'color-mix(in srgb, var(--accent-bright) 12%, var(--bg-main))'
                  : 'var(--bg-main)',
                border: isTarget ? '1px solid var(--accent-bright)' : '1px solid var(--border-secondary)',
                borderRadius: 'var(--radius-small)',
                cursor: isConnecting ? 'wait' : 'pointer',
                opacity: isConnecting ? 0.65 : 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                  {p.port}
                </span>
                {connection.isConnected && connection.port === p.port ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-bright)' }}>
                    <CheckCircle2 size={12} /> Connected
                  </span>
                ) : isTarget ? (
                  <span style={{ fontSize: '11px', color: 'var(--accent-bright)' }}>
                    Selected
                  </span>
                ) : (
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Available</span>
                )}
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                {p.description || p.manufacturer}
              </div>

              <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Baud Rate: {connection.baudRate} bps
              </div>
            </div>
          );
        })}
        {availablePorts.length === 0 && (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            No serial ports detected. Connect a board and rescan.
          </div>
        )}
      </div>

      <div
        style={{
          marginTop: 'auto',
          padding: '10px',
          backgroundColor: 'var(--bg-main)',
          border: '1px solid var(--border-secondary)',
          borderRadius: 'var(--radius-small)',
          fontSize: '11px',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: '4px', color: 'var(--text-primary)' }}>
          Active Target:
        </div>
        <div>Board: {boardConfig.board || 'No board selected'}</div>
        <div>Framework: {boardConfig.framework || 'None'}</div>
        <div>Environment: {boardConfig.environment || 'unselected'}</div>
      </div>
      </div>
    </div>
  );
};
